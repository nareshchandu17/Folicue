import { describe, it, expect, beforeEach, vi } from 'vitest';

const mockCommunityState = vi.hoisted(() => {
  const store = new Map<string, Map<string, Record<string, any>>>();
  const deletedFiles: string[] = [];

  const getCol = (name: string) => {
    if (!store.has(name)) store.set(name, new Map());
    return store.get(name)!;
  };

  const makeDocRef = (colName: string, docId: string): any => ({
    id: docId,
    _colName: colName,
    collection: (subCol: string) => makeCollectionRef(`${colName}/${docId}/${subCol}`),
    get: async () => {
      const data = getCol(colName).get(docId);
      return {
        exists: Boolean(data),
        id: docId,
        ref: makeDocRef(colName, docId),
        data: () => (data ? { ...data } : undefined),
      };
    },
    set: async (data: Record<string, any>, opts?: { merge?: boolean }) => {
      const col = getCol(colName);
      const prev = opts?.merge ? col.get(docId) || {} : {};
      col.set(docId, { ...prev, ...data });
    },
    update: async (data: Record<string, any>) => {
      const col = getCol(colName);
      const prev = col.get(docId);
      if (!prev) throw new Error('Doc not found');
      col.set(docId, { ...prev, ...data });
    },
    delete: async () => {
      getCol(colName).delete(docId);
    },
  });

  const makeCollectionRef = (colName: string) => ({
    doc: (docId?: string) =>
      makeDocRef(colName, docId || `doc_${Math.random().toString(36).slice(2, 10)}`),
    where: (field: string, _op: string, value: any) => ({
      limit: () => ({
        get: async () => ({
          empty: Array.from(getCol(colName).values()).filter((d) => d[field] === value).length === 0,
          docs: Array.from(getCol(colName).entries())
            .filter(([, d]) => d[field] === value)
            .map(([id, d]) => ({ id, ref: makeDocRef(colName, id), data: () => ({ ...d }) })),
        }),
      }),
    }),
    get: async () => ({
      empty: getCol(colName).size === 0,
      docs: Array.from(getCol(colName).entries()).map(([id, d]) => ({
        id,
        ref: makeDocRef(colName, id),
        data: () => ({ ...d }),
      })),
    }),
  });

  const adminDb = {
    collection: (colName: string) => makeCollectionRef(colName),
    batch: () => {
      const ops: Array<() => void> = [];
      return {
        delete: (ref: any) => ops.push(() => getCol(ref._colName).delete(ref.id)),
        commit: async () => ops.forEach((op) => op()),
      };
    },
    runTransaction: async <T>(fn: (tx: any) => Promise<T>): Promise<T> => {
      const ops: Array<() => void> = [];
      const tx = {
        get: async (ref: any) => ref.get(),
        set: (ref: any, data: Record<string, any>) =>
          ops.push(() => getCol(ref._colName).set(ref.id, { ...data })),
        update: (ref: any, data: Record<string, any>) =>
          ops.push(() => {
            const prev = getCol(ref._colName).get(ref.id) || {};
            getCol(ref._colName).set(ref.id, { ...prev, ...data });
          }),
        delete: (ref: any) => ops.push(() => getCol(ref._colName).delete(ref.id)),
      };
      const res = await fn(tx);
      ops.forEach((op) => op());
      return res;
    },
  };

  const adminStorage = {
    bucket: () => ({
      file: (storagePath: string) => ({
        delete: async () => {
          deletedFiles.push(storagePath);
        },
      }),
    }),
  };

  return {
    firebaseAdmin: { adminDb, adminStorage, adminAuth: null, adminMessaging: null },
    seedDoc: (col: string, id: string, data: Record<string, any>) => getCol(col).set(id, data),
    getDeletedFiles: () => [...deletedFiles],
    clear: () => {
      store.clear();
      deletedFiles.length = 0;
    },
  };
});

vi.mock('../src/services/firebase-admin', () => ({
  firebaseAdmin: mockCommunityState.firebaseAdmin,
}));

import { SafeStoragePathSchema } from '../src/server/communitySchemas';
import {
  assertOwnedCommunityPath,
  CommunityServiceError,
  createForumPost,
  updateForumPost,
  deleteForumPost,
  createComment,
  updateComment,
  createCommunityTip,
  updateCommunityTip,
} from '../src/server/communityService';
import type { AuthenticatedUser } from '../src/server/authMiddleware';

describe('SEC-02 — Community Storage Ownership Enforcement', () => {
  const ATTACKER: AuthenticatedUser = {
    uid: 'attacker_uid_111',
    email: 'attacker@folicue.ai',
    emailVerified: true,
    role: 'member',
  };
  const VICTIM_UID = 'victim_uid_999';

  beforeEach(() => {
    mockCommunityState.clear();
  });

  it('assertOwnedCommunityPath rejects foreign UIDs, wrong scopes, and path traversal with 403', () => {
    expect(() =>
      assertOwnedCommunityPath(ATTACKER.uid, `community/${ATTACKER.uid}/posts/photo.jpg`, 'posts')
    ).not.toThrow();

    expect(() =>
      assertOwnedCommunityPath(ATTACKER.uid, `community/${VICTIM_UID}/posts/photo.jpg`, 'posts')
    ).toThrow(CommunityServiceError);

    expect(() =>
      assertOwnedCommunityPath(ATTACKER.uid, `community/${ATTACKER.uid}/comments/photo.jpg`, 'posts')
    ).toThrow(CommunityServiceError);

    expect(() =>
      assertOwnedCommunityPath(ATTACKER.uid, `community/${ATTACKER.uid}/posts/../victim.jpg`, 'posts')
    ).toThrow(CommunityServiceError);

    expect(SafeStoragePathSchema.safeParse(`community/${ATTACKER.uid}/posts/../victim.jpg`).success).toBe(
      false
    );
  });

  it('BLOCKS creating or updating a post with another user storage path (403) and never deletes victim file', async () => {
    const victimPath = `community/${VICTIM_UID}/posts/secret_leaf.jpg`;

    await expect(
      createForumPost(ATTACKER, {
        title: 'My Monstera Post',
        content: 'Sharing a healthy leaf update with the community.',
        category: 'showcase',
        photoStoragePath: victimPath,
      })
    ).rejects.toMatchObject({ statusCode: 403 });

    const ownPost = await createForumPost(ATTACKER, {
      title: 'My Legit Post',
      content: 'Sharing my own legitimate leaf update here.',
      category: 'showcase',
      photoStoragePath: `community/${ATTACKER.uid}/posts/own1.jpg`,
    });

    await expect(
      updateForumPost(ATTACKER, ownPost.id, {
        photoStoragePath: victimPath,
      })
    ).rejects.toMatchObject({ statusCode: 403 });

    expect(mockCommunityState.getDeletedFiles()).toEqual([]);

    // Legitimate owner replacement deletes only owner's old file
    await updateForumPost(ATTACKER, ownPost.id, {
      photoStoragePath: `community/${ATTACKER.uid}/posts/own2.jpg`,
    });
    expect(mockCommunityState.getDeletedFiles()).toEqual([
      `community/${ATTACKER.uid}/posts/own1.jpg`,
    ]);
  });

  it('BLOCKS deleting a foreign stored path even if already present on a document', async () => {
    const victimPath = `community/${VICTIM_UID}/posts/victim_stored.jpg`;
    mockCommunityState.seedDoc('forumPosts', 'poisoned_post_1', {
      userId: ATTACKER.uid,
      title: 'Poisoned Post',
      content: 'Testing defense in depth on storage delete.',
      status: 'active',
      photoStoragePath: victimPath,
    });

    await deleteForumPost(ATTACKER, 'poisoned_post_1');
    expect(mockCommunityState.getDeletedFiles()).toEqual([]);
  });

  it('BLOCKS creating or updating comments and tips with another user storage path (403)', async () => {
    const post = await createForumPost(ATTACKER, {
      title: 'Host Post for Comments',
      content: 'A discussion post to test comment media ownership.',
      category: 'question',
    });

    await expect(
      createComment(ATTACKER, post.id, {
        content: 'Trying to attach victim comment image',
        photoStoragePath: `community/${VICTIM_UID}/comments/victim.jpg`,
      })
    ).rejects.toMatchObject({ statusCode: 403 });

    const comment = await createComment(ATTACKER, post.id, {
      content: 'Legit comment with my own image',
      photoStoragePath: `community/${ATTACKER.uid}/comments/mine.jpg`,
    });

    await expect(
      updateComment(ATTACKER, post.id, comment.id, {
        content: 'Trying to swap to victim image',
        photoStoragePath: `community/${VICTIM_UID}/comments/victim.jpg`,
      })
    ).rejects.toMatchObject({ statusCode: 403 });

    await expect(
      createCommunityTip(ATTACKER, {
        title: 'Watering Tip',
        tip: 'Always check top two inches of soil before watering.',
        photoStoragePath: `community/${VICTIM_UID}/tips/victim_tip.jpg`,
      })
    ).rejects.toMatchObject({ statusCode: 403 });

    const tip = await createCommunityTip(ATTACKER, {
      title: 'Legit Tip',
      tip: 'Always check top two inches of soil before watering.',
      photoStoragePath: `community/${ATTACKER.uid}/tips/mine_tip.jpg`,
    });

    await expect(
      updateCommunityTip(ATTACKER, tip.id, {
        photoStoragePath: `community/${VICTIM_UID}/tips/victim_tip.jpg`,
      })
    ).rejects.toMatchObject({ statusCode: 403 });

    expect(mockCommunityState.getDeletedFiles()).toEqual([]);
  });
});
