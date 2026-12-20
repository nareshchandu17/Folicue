import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockState = vi.hoisted(() => {
  const store = new Map<string, Map<string, Record<string, any>>>();
  const getCol = (name: string) => {
    if (!store.has(name)) store.set(name, new Map());
    return store.get(name)!;
  };
  const makeDocRef = (colName: string, docId: string): any => ({
    id: docId,
    _colName: colName,
    get: async () => {
      const data = getCol(colName).get(docId);
      return {
        exists: Boolean(data),
        id: docId,
        data: () => (data ? { ...data } : undefined),
      };
    },
    set: async (data: Record<string, any>, opts?: { merge?: boolean }) => {
      const col = getCol(colName);
      const prev = opts?.merge ? col.get(docId) || {} : {};
      col.set(docId, { ...prev, ...data });
    },
  });
  const adminDb = {
    collection: (name: string) => ({
      doc: (id?: string) => makeDocRef(name, id || `doc_${getCol(name).size + 1}`),
    }),
  };
  return {
    firebaseAdmin: { adminDb, adminStorage: null, adminAuth: null, adminMessaging: null },
    getCol,
    clear: () => store.clear(),
  };
});

vi.mock('../src/services/firebase-admin', () => ({
  firebaseAdmin: mockState.firebaseAdmin,
}));

import {
  MAX_INLINE_COMMUNITY_IMAGE_CHARS,
  SafeImageUrlSchema,
} from '../src/server/communitySchemas';
import {
  CommunityServiceError,
  buildCursorContextHash,
  createForumPost,
  decodeCommunityCursor,
  encodeCommunityCursor,
} from '../src/server/communityService';

describe('Community API Hardening — Cursors, Photo URLs & Durable Idempotency', () => {
  beforeEach(() => {
    mockState.clear();
  });

  it('signs and binds pagination cursors to user, op, filter context, and expiration', () => {
    const secret = 'community-cursor-secret-test';
    const now = 1_700_000_000_000;
    const contextHash = buildCursorContextHash({ sort: 'trending', category: 'all', q: '' });

    const token = encodeCommunityCursor(
      {
        id: 'post_123',
        sortVal: 42,
        createdAtMs: now - 10_000,
        uid: 'user_1',
        op: 'posts',
        contextHash,
      },
      { nowMs: now, ttlMs: 60_000, secret }
    );

    // Valid decode
    const decoded = decodeCommunityCursor(
      token,
      { uid: 'user_1', op: 'posts', contextHash },
      { nowMs: now + 5_000, secret }
    );
    expect(decoded?.id).toBe('post_123');

    // Unsigned plain Base64 JSON -> rejected
    const unsigned = Buffer.from(
      JSON.stringify({ id: 'post_123', sortVal: 42, createdAtMs: now, uid: 'user_1', op: 'posts', contextHash, exp: now + 60_000 })
    ).toString('base64url');
    expect(() =>
      decodeCommunityCursor(unsigned, { uid: 'user_1', op: 'posts', contextHash }, { nowMs: now, secret })
    ).toThrow(CommunityServiceError);

    // Different user -> rejected
    expect(() =>
      decodeCommunityCursor(token, { uid: 'user_2', op: 'posts', contextHash }, { nowMs: now, secret })
    ).toThrow(CommunityServiceError);

    // Different filter/sort context -> rejected
    const otherContext = buildCursorContextHash({ sort: 'newest', category: 'question', q: '' });
    expect(() =>
      decodeCommunityCursor(token, { uid: 'user_1', op: 'posts', contextHash: otherContext }, { nowMs: now, secret })
    ).toThrow(CommunityServiceError);

    // Expired cursor -> rejected
    expect(() =>
      decodeCommunityCursor(token, { uid: 'user_1', op: 'posts', contextHash }, { nowMs: now + 61_000, secret })
    ).toThrow(CommunityServiceError);
  });

  it('restricts SafeImageUrlSchema to controlled Firebase Storage URLs and bounded raster data URIs', () => {
    expect(
      SafeImageUrlSchema.safeParse('https://firebasestorage.googleapis.com/v0/b/folicue/o/a.jpg').success
    ).toBe(true);
    expect(
      SafeImageUrlSchema.safeParse('https://storage.googleapis.com/folicue/community/u1/posts/a.png').success
    ).toBe(true);
    expect(
      SafeImageUrlSchema.safeParse('data:image/jpeg;base64,/9j/4AAQSkZJRg==').success
    ).toBe(true);

    // Arbitrary external HTTPS URL -> rejected
    expect(
      SafeImageUrlSchema.safeParse('https://evil.example.com/pixel.png').success
    ).toBe(false);

    // SVG data URI (XSS vector) -> rejected
    const svg = Buffer.from('<svg onload="alert(1)"></svg>').toString('base64');
    expect(
      SafeImageUrlSchema.safeParse(`data:image/svg+xml;base64,${svg}`).success
    ).toBe(false);

    // Excessive inline data URI -> rejected
    const huge = `data:image/png;base64,${'A'.repeat(MAX_INLINE_COMMUNITY_IMAGE_CHARS)}`;
    expect(SafeImageUrlSchema.safeParse(huge).success).toBe(false);
  });

  it('persists submission idempotency in Firestore communityIdempotency across calls', async () => {
    const actor = {
      uid: 'user_idem_1',
      email: 'grower@folicue.ai',
      emailVerified: true,
      role: 'member' as const,
    };

    const first = await createForumPost(
      actor,
      {
        title: 'Monstera aerial roots',
        content: 'Should I guide aerial roots into the moss pole or trim them?',
        category: 'question',
      },
      'idem-key-123'
    );
    expect(first.id).toBeTruthy();
    expect(mockState.getCol('communityIdempotency').size).toBe(1);
    expect(mockState.getCol('forumPosts').size).toBe(1);

    const second = await createForumPost(
      actor,
      {
        title: 'Monstera aerial roots',
        content: 'Should I guide aerial roots into the moss pole or trim them?',
        category: 'question',
      },
      'idem-key-123'
    );
    expect(second).toEqual({ id: first.id, deduplicated: true });
    expect(mockState.getCol('forumPosts').size).toBe(1);
  });
});
