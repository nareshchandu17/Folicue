import http from 'http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

process.env.NODE_ENV = 'test';
process.env.GEMINI_API_KEY = 'test-gemini-key';

const {
  store,
  getColMap,
  getSubMap,
  mockAdminDb,
  mockAdminAuth,
  mockAdminStorage,
  mockAnalyzePlantImage,
  mockDiagnosePlantDisease,
  mockValidateAndSanitizeImage,
} = vi.hoisted(() => {
  type DocMap = Map<string, Record<string, any>>;

  const store: {
    collections: Map<string, DocMap>;
    subcollections: Map<string, DocMap>;
    storageFiles: Map<string, { name: string }>;
    deletedStorageCalls: string[];
    deletedAuthUsers: string[];
    failNextCollection?: string;
    failStorageOnce?: boolean;
  } = {
    collections: new Map(),
    subcollections: new Map(),
    storageFiles: new Map(),
    deletedStorageCalls: [],
    deletedAuthUsers: [],
  };

  function getColMap(name: string): DocMap {
    let m = store.collections.get(name);
    if (!m) {
      m = new Map();
      store.collections.set(name, m);
    }
    return m;
  }

  function getSubMap(parentPath: string, subName: string): DocMap {
    const key = `${parentPath}/${subName}`;
    let m = store.subcollections.get(key);
    if (!m) {
      m = new Map();
      store.subcollections.set(key, m);
    }
    return m;
  }

  function makeDocRef(map: DocMap, path: string, id: string): any {
    return {
      id,
      path,
      async get() {
        const data = map.get(id);
        return {
          id,
          exists: data !== undefined,
          data: () => (data ? { ...data } : undefined),
          ref: makeDocRef(map, path, id),
        };
      },
      async set(data: Record<string, any>, opts?: { merge?: boolean }) {
        const prev = map.get(id) || {};
        map.set(id, opts?.merge ? { ...prev, ...data } : { ...data });
      },
      async update(data: Record<string, any>) {
        const prev = map.get(id);
        if (!prev) throw new Error(`Document ${path} does not exist`);
        map.set(id, { ...prev, ...data });
      },
      async delete() {
        map.delete(id);
      },
      collection(subName: string) {
        const subMap = getSubMap(path, subName);
        return makeCollectionRef(subMap, `${path}/${subName}`);
      },
    };
  }

  function makeQuery(
    entriesProvider: () => Array<{ id: string; path: string; data: Record<string, any>; ref: any }>,
    filters: Array<{ field: string; value: any }> = [],
    limitCount?: number
  ): any {
    return {
      where(field: string, _op: string, value: any) {
        return makeQuery(entriesProvider, [...filters, { field, value }], limitCount);
      },
      limit(n: number) {
        return makeQuery(entriesProvider, filters, n);
      },
      async get() {
        let items = entriesProvider().filter((entry) =>
          filters.every((f) => entry.data?.[f.field] === f.value)
        );
        if (typeof limitCount === 'number') {
          items = items.slice(0, limitCount);
        }
        return {
          empty: items.length === 0,
          size: items.length,
          docs: items.map((item) => ({
            id: item.id,
            exists: true,
            data: () => ({ ...item.data }),
            ref: item.ref,
          })),
        };
      },
    };
  }

  function makeCollectionRef(map: DocMap, basePath: string): any {
    const entriesProvider = () =>
      Array.from(map.entries()).map(([id, data]) => {
        const docPath = `${basePath}/${id}`;
        return {
          id,
          path: docPath,
          data,
          ref: makeDocRef(map, docPath, id),
        };
      });

    return {
      ...makeQuery(entriesProvider),
      doc(id: string) {
        return makeDocRef(map, `${basePath}/${id}`, id);
      },
    };
  }

  const mockAdminDb: any = {
    collection(name: string) {
      if (store.failNextCollection === name) {
        store.failNextCollection = undefined;
        return {
          where() {
            return {
              limit() {
                return {
                  async get() {
                    throw new Error(`Simulated Firestore failure on ${name}`);
                  },
                };
              },
            };
          },
          doc(id: string) {
            return makeDocRef(getColMap(name), `${name}/${id}`, id);
          },
        };
      }
      return makeCollectionRef(getColMap(name), name);
    },
    collectionGroup(subName: string) {
      const entriesProvider = () => {
        const all: Array<{ id: string; path: string; data: Record<string, any>; ref: any }> = [];
        for (const [key, map] of store.subcollections.entries()) {
          if (key.endsWith(`/${subName}`)) {
            for (const [id, data] of map.entries()) {
              const docPath = `${key}/${id}`;
              all.push({
                id,
                path: docPath,
                data,
                ref: makeDocRef(map, docPath, id),
              });
            }
          }
        }
        return all;
      };
      return makeQuery(entriesProvider);
    },
    batch() {
      const ops: Array<() => Promise<void>> = [];
      return {
        delete(ref: any) {
          ops.push(() => ref.delete());
        },
        update(ref: any, data: Record<string, any>) {
          ops.push(() => ref.update(data));
        },
        set(ref: any, data: Record<string, any>, opts?: { merge?: boolean }) {
          ops.push(() => ref.set(data, opts));
        },
        async commit() {
          if (ops.length > 500) {
            throw new Error(`Batch exceeded 500 operations: ${ops.length}`);
          }
          for (const op of ops) {
            await op();
          }
        },
      };
    },
    async runTransaction<T>(fn: (tx: any) => Promise<T>): Promise<T> {
      const txOps: Array<() => Promise<void>> = [];
      const tx = {
        async get(ref: any) {
          return ref.get();
        },
        set(ref: any, data: Record<string, any>, opts?: { merge?: boolean }) {
          txOps.push(() => ref.set(data, opts));
        },
        update(ref: any, data: Record<string, any>) {
          txOps.push(() => ref.update(data));
        },
        delete(ref: any) {
          txOps.push(() => ref.delete());
        },
      };
      const res = await fn(tx);
      for (const op of txOps) {
        await op();
      }
      return res;
    },
  };

  const mockAdminAuth = {
    async verifyIdToken(token: string) {
      if (token === 'valid-token-user-1') {
        return {
          uid: 'user-1',
          email: 'user1@example.com',
          email_verified: true,
          auth_time: Math.floor(Date.now() / 1000),
        };
      }
      throw new Error('Invalid token');
    },
    async updateUser(uid: string, props: Record<string, any>) {
      (store as any).authEvents = (store as any).authEvents || [];
      (store as any).authEvents.push({ type: 'updateUser', uid, props });
    },
    async revokeRefreshTokens(uid: string) {
      (store as any).authEvents = (store as any).authEvents || [];
      (store as any).authEvents.push({ type: 'revokeRefreshTokens', uid });
    },
    async deleteUser(uid: string) {
      (store as any).authEvents = (store as any).authEvents || [];
      (store as any).authEvents.push({ type: 'deleteUser', uid });
      store.deletedAuthUsers.push(uid);
    },
  };

  const mockAdminStorage = {
    bucket() {
      return {
        async getFiles(opts: { prefix: string; maxResults?: number; pageToken?: string }) {
          if (store.failStorageOnce) {
            store.failStorageOnce = false;
            throw new Error('Simulated Storage list failure');
          }
          const matching = Array.from(store.storageFiles.values())
            .filter((f) => f.name.startsWith(opts.prefix))
            .sort((a, b) => a.name.localeCompare(b.name));

          const afterCursor = opts.pageToken
            ? matching.filter((f) => f.name > opts.pageToken!)
            : matching;
          const pageSize = 2;
          const slice = afterCursor.slice(0, pageSize);
          const nextQuery =
            afterCursor.length > pageSize
              ? { pageToken: slice[slice.length - 1].name }
              : undefined;

          const fileObjs = slice.map((f) => ({
            name: f.name,
            async delete() {
              store.deletedStorageCalls.push(f.name);
              store.storageFiles.delete(f.name);
            },
          }));
          return [fileObjs, nextQuery];
        },
      };
    },
  };

  return {
    store,
    getColMap,
    getSubMap,
    mockAdminDb,
    mockAdminAuth,
    mockAdminStorage,
    mockAnalyzePlantImage: vi.fn(),
    mockDiagnosePlantDisease: vi.fn(),
    mockValidateAndSanitizeImage: vi.fn(),
  };
});

vi.mock('../src/services/firebase-admin', () => ({
  firebaseAdmin: {
    adminDb: mockAdminDb,
    adminAuth: mockAdminAuth,
    adminStorage: mockAdminStorage,
  },
}));

vi.mock('../src/server/rateLimiter', async () => {
  const actual = await vi.importActual<typeof import('../src/server/rateLimiter')>(
    '../src/server/rateLimiter'
  );
  return {
    ...actual,
    rateLimitMutation: () => (_req: any, _res: any, next: any) => next(),
    checkAuthenticatedAccountRateLimit: async () => ({ allowed: true, retryAfterSec: 0 }),
    checkAnonymousIpRateLimit: async () => ({ allowed: true, retryAfterSec: 0 }),
  };
});

vi.mock('../src/server/geminiService', () => ({
  serverAnalyzePlantImage: mockAnalyzePlantImage,
  serverDiagnosePlantDisease: mockDiagnosePlantDisease,
  serverChatWithGardeningExpertStream: vi.fn(),
  serverGenerateSpeech: vi.fn(),
  serverTranscribeAudio: vi.fn(),
  serverGenerateChatTitle: vi.fn(),
}));

vi.mock('../src/server/aiValidation', async () => {
  const actual = await vi.importActual<typeof import('../src/server/aiValidation')>(
    '../src/server/aiValidation'
  );
  return {
    ...actual,
    validateAndSanitizeImage: mockValidateAndSanitizeImage,
  };
});

import { createApp } from '../server';
import {
  checkUserScanQuota,
  commitUserScanQuota,
  releaseUserScanQuota,
  reserveUserScanQuota,
} from '../src/server/scanQuotaService';
import { executeDurableAccountDeletion } from '../src/server/accountDeletionService';

describe('AI Cost Control (Atomic Quota Reservation) & Account Deletion Hardening', () => {
  let server: http.Server;
  let baseUrl: string;

  beforeEach(async () => {
    store.collections.clear();
    store.subcollections.clear();
    store.storageFiles.clear();
    store.deletedStorageCalls = [];
    store.deletedAuthUsers = [];
    store.failNextCollection = undefined;
    store.failStorageOnce = false;

    mockAnalyzePlantImage.mockReset();
    mockDiagnosePlantDisease.mockReset();
    mockValidateAndSanitizeImage.mockReset();
    mockValidateAndSanitizeImage.mockResolvedValue({
      base64: 'c2FuaXRpemVk',
      mimeType: 'image/jpeg',
    });

    const app = await createApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address() as { port: number };
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  afterEach(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  async function postJson(path: string, body: Record<string, any>) {
    const res = await fetch(`${baseUrl}${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer valid-token-user-1',
      },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, body: data };
  }

  describe('1. Atomic Scan Quota Reservation', () => {
    it('prevents concurrent requests from exceeding the 5-scan monthly limit', async () => {
      mockAnalyzePlantImage.mockImplementation(async () => {
        await new Promise((r) => setTimeout(r, 15));
        return { commonName: 'Monstera', scientificName: 'Monstera deliciosa' };
      });

      const responses = await Promise.all(
        Array.from({ length: 8 }, () =>
          postJson('/api/gemini/analyze', { image: 'data:image/png;base64,iVBORw0KGgo=' })
        )
      );

      const okCount = responses.filter((r) => r.status === 200).length;
      const limitedCount = responses.filter(
        (r) => r.status === 429 && r.body.code === 'SCAN_QUOTA_EXCEEDED'
      ).length;

      expect(okCount).toBe(5);
      expect(limitedCount).toBe(3);
      expect(mockAnalyzePlantImage).toHaveBeenCalledTimes(5);

      const quota = await checkUserScanQuota('user-1');
      expect(quota.used).toBe(5);
      expect(quota.remaining).toBe(0);
    });

    it('releases reservation when Gemini errors, times out, or image validation fails', async () => {
      // 1. Gemini error on /analyze
      mockAnalyzePlantImage.mockRejectedValueOnce(new Error('Gemini upstream timeout'));
      const failGeminiRes = await postJson('/api/gemini/analyze', {
        image: 'data:image/png;base64,iVBORw0KGgo=',
      });
      expect(failGeminiRes.status).toBe(500);

      // 2. Image validation error on /diagnose
      const { MediaValidationError } = await import('../src/server/aiValidation');
      mockValidateAndSanitizeImage.mockRejectedValueOnce(
        new MediaValidationError('Unsupported image format', 400)
      );
      const failMediaRes = await postJson('/api/gemini/diagnose', {
        image: 'data:image/png;base64,bad',
      });
      expect(failMediaRes.status).toBe(400);

      // Quota must still have 0 used and 5 remaining
      const quotaAfterFailures = await checkUserScanQuota('user-1');
      expect(quotaAfterFailures.used).toBe(0);
      expect(quotaAfterFailures.remaining).toBe(5);

      // Subsequent valid diagnose call succeeds and consumes 1 scan
      mockDiagnosePlantDisease.mockResolvedValueOnce({ issue: 'Healthy' });
      const okRes = await postJson('/api/gemini/diagnose', {
        image: 'data:image/png;base64,iVBORw0KGgo=',
      });
      expect(okRes.status).toBe(200);

      const quotaAfterSuccess = await checkUserScanQuota('user-1');
      expect(quotaAfterSuccess.used).toBe(1);
      expect(quotaAfterSuccess.remaining).toBe(4);
    });

    it('makes reserve, commit, and release operations idempotent', async () => {
      const r1 = await reserveUserScanQuota('user-1', 'idem-key-123');
      const r2 = await reserveUserScanQuota('user-1', 'idem-key-123');
      expect(r1.reservationId).toBe(r2.reservationId);
      expect(r2.reserved).toBe(1);

      const c1 = await commitUserScanQuota('user-1', r1.reservationId);
      const c2 = await commitUserScanQuota('user-1', r1.reservationId);
      expect(c1.used).toBe(1);
      expect(c1.reserved).toBe(0);
      expect(c2.used).toBe(1);
      expect(c2.reserved).toBe(0);

      // Releasing an already-committed reservation must be a safe no-op
      const relAfterCommit = await releaseUserScanQuota('user-1', r1.reservationId);
      expect(relAfterCommit.used).toBe(1);
      expect(relAfterCommit.reserved).toBe(0);

      // Reserve another and release twice idempotently
      const r3 = await reserveUserScanQuota('user-1', 'idem-key-456');
      expect(r3.reserved).toBe(1);
      const rel1 = await releaseUserScanQuota('user-1', r3.reservationId);
      const rel2 = await releaseUserScanQuota('user-1', r3.reservationId);
      expect(rel1.used).toBe(1);
      expect(rel1.reserved).toBe(0);
      expect(rel2.used).toBe(1);
      expect(rel2.reserved).toBe(0);
    });

    it('replays committed idempotency key without re-calling Gemini and rejects operation mismatch or active concurrent key', async () => {
      mockAnalyzePlantImage.mockResolvedValueOnce({ commonName: 'Aloe Vera' });

      const first = await fetch(`${baseUrl}/api/gemini/analyze`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer valid-token-user-1',
          'x-idempotency-key': 'scan-key-abc123',
        },
        body: JSON.stringify({ image: 'data:image/png;base64,iVBORw0KGgo=' }),
      });
      expect(first.status).toBe(200);
      expect((await first.json()).commonName).toBe('Aloe Vera');
      expect(mockAnalyzePlantImage).toHaveBeenCalledTimes(1);

      // Replay with same key & operation returns cached result without calling Gemini again
      const replay = await fetch(`${baseUrl}/api/gemini/analyze`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer valid-token-user-1',
          'x-idempotency-key': 'scan-key-abc123',
        },
        body: JSON.stringify({ image: 'data:image/png;base64,iVBORw0KGgo=' }),
      });
      expect(replay.status).toBe(200);
      expect(replay.headers.get('x-idempotency-replay')).toBe('true');
      expect((await replay.json()).commonName).toBe('Aloe Vera');
      expect(mockAnalyzePlantImage).toHaveBeenCalledTimes(1);

      // Reusing same key for a different operation (/diagnose) is rejected with 409
      const mismatch = await fetch(`${baseUrl}/api/gemini/diagnose`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer valid-token-user-1',
          'x-idempotency-key': 'scan-key-abc123',
        },
        body: JSON.stringify({ image: 'data:image/png;base64,iVBORw0KGgo=' }),
      });
      expect(mismatch.status).toBe(409);
      expect((await mismatch.json()).code).toBe('IDEMPOTENCY_OPERATION_MISMATCH');

      // Active unexpired reservation blocks concurrent duplicate execution
      const activeRes = await reserveUserScanQuota('user-1', 'inflight-key-999', {
        operation: 'analyze',
        nowMs: 1_000_000,
      });
      expect(activeRes.shouldExecute).toBe(true);
      const dupInflight = await reserveUserScanQuota('user-1', 'inflight-key-999', {
        operation: 'analyze',
        nowMs: 1_000_000 + 10_000,
      });
      expect(dupInflight.shouldExecute).toBe(false);
      expect(dupInflight.inProgress).toBe(true);
    });

    it('reclaims expired reservations with a new leaseToken and blocks late commits with old lease', async () => {
      const t0 = 1_700_000_000_000;
      const r1 = await reserveUserScanQuota('user-1', 'expiring-key-001', {
        operation: 'analyze',
        nowMs: t0,
      });
      expect(r1.shouldExecute).toBe(true);
      expect(r1.reserved).toBe(1);

      // After TTL (6 minutes later), another request reclaims the expired reservation
      const reclaimed = await reserveUserScanQuota('user-1', 'expiring-key-001', {
        operation: 'analyze',
        nowMs: t0 + 6 * 60 * 1000,
      });
      expect(reclaimed.shouldExecute).toBe(true);
      expect(reclaimed.leaseToken).not.toBe(r1.leaseToken);
      expect(reclaimed.reserved).toBe(1); // Did NOT inflate reservedCount!

      // Late request with old leaseToken cannot commit
      await expect(
        commitUserScanQuota('user-1', r1.reservationId, {
          leaseToken: r1.leaseToken,
          nowMs: t0 + 6 * 60 * 1000 + 1000,
        })
      ).rejects.toMatchObject({ code: 'RESERVATION_LEASE_LOST' });

      // Current holder commits cleanly
      const committed = await commitUserScanQuota('user-1', reclaimed.reservationId, {
        leaseToken: reclaimed.leaseToken,
        nowMs: t0 + 6 * 60 * 1000 + 2000,
      });
      expect(committed.used).toBe(1);
      expect(committed.reserved).toBe(0);
    });
  });

  describe('2. Durable Account Deletion & Nested Cleanup', () => {
    it('deletes all actual user collections, nested subcollections, cross-post comments, and Storage media while preserving other users', async () => {
      const uid = 'user-1';
      const otherUid = 'user-2';

      // Seed top-level user-owned collections
      getColMap('plants').set('p1', { userId: uid, name: 'Fern' });
      getColMap('plants').set('p2', { userId: otherUid, name: 'Other Fern' });
      getSubMap('plants/p1', 'healthHistory').set('hh1', { score: 90 });
      getSubMap('plants/p2', 'healthHistory').set('hh2', { score: 80 });

      getColMap('forumPosts').set('fp1', { userId: uid, title: 'My post' });
      getColMap('forumPosts').set('fp2', { userId: otherUid, title: 'Other post' });
      getSubMap('forumPosts/fp1', 'comments').set('c1', { userId: otherUid, body: 'Reply on my post' });
      getSubMap('forumPosts/fp2', 'comments').set('c2', { userId: uid, body: 'My reply on other post' });
      getSubMap('forumPosts/fp2', 'comments').set('c3', { userId: otherUid, body: 'Other reply' });

      for (const col of [
        'reminders',
        'careLogs',
        'feedback',
        'notifications',
        'chatHistory',
        'chatThreads',
        'communityTips',
        'tipVotes',
        'forumReports',
        'forumLikes',
      ]) {
        getColMap(col).set(`${col}-u1`, { userId: uid });
        getColMap(col).set(`${col}-u2`, { userId: otherUid });
      }
      getColMap('communityIdempotency').set('idem-1', { uid });
      getColMap('communityIdempotency').set('idem-2', { uid: otherUid });

      // Single-doc user records & nested subcollections
      getColMap('users').set(uid, { userId: uid, displayName: 'User 1' });
      getColMap('users').set(otherUid, { userId: otherUid, displayName: 'User 2' });
      getSubMap(`users/${uid}`, 'appState').set('ui', { theme: 'light' });
      getColMap('userPreferences').set(uid, { theme: 'light' });
      getColMap('scanQuotas').set(uid, { used: 2 });
      getSubMap(`scanQuotas/${uid}`, 'reservations').set('res1', { status: 'committed' });
      getColMap('userRoles').set(uid, { role: 'member' });
      getColMap('subscriptions').set(uid, { planId: 'pro' });
      getColMap('newsletterSubscribers').set('user1@example.com', { email: 'user1@example.com' });

      // Storage media (3 files for user-1 across >1 page, 1 file for user-2)
      store.storageFiles.set(`community/${uid}/posts/a.jpg`, { name: `community/${uid}/posts/a.jpg` });
      store.storageFiles.set(`community/${uid}/posts/b.jpg`, { name: `community/${uid}/posts/b.jpg` });
      store.storageFiles.set(`community/${uid}/comments/c.jpg`, { name: `community/${uid}/comments/c.jpg` });
      store.storageFiles.set(`community/${otherUid}/posts/keep.jpg`, {
        name: `community/${otherUid}/posts/keep.jpg`,
      });

      const result = await executeDurableAccountDeletion({
        uid,
        email: 'User1@Example.com',
      });

      expect(result.status).toBe('completed');
      expect(store.deletedAuthUsers).toEqual([uid]);

      // All user-1 data is gone
      expect(getColMap('plants').has('p1')).toBe(false);
      expect(getSubMap('plants/p1', 'healthHistory').size).toBe(0);
      expect(getColMap('forumPosts').has('fp1')).toBe(false);
      expect(getSubMap('forumPosts/fp1', 'comments').size).toBe(0);
      expect(getSubMap('forumPosts/fp2', 'comments').has('c2')).toBe(false);
      expect(getSubMap(`users/${uid}`, 'appState').size).toBe(0);
      expect(getSubMap(`scanQuotas/${uid}`, 'reservations').size).toBe(0);
      expect(getColMap('users').has(uid)).toBe(false);
      expect(getColMap('userPreferences').has(uid)).toBe(false);
      expect(getColMap('scanQuotas').has(uid)).toBe(false);
      expect(getColMap('newsletterSubscribers').has('user1@example.com')).toBe(false);
      expect(store.deletedStorageCalls.sort()).toEqual([
        `community/${uid}/comments/c.jpg`,
        `community/${uid}/posts/a.jpg`,
        `community/${uid}/posts/b.jpg`,
      ]);

      // Other user's data and Storage media remain untouched
      expect(getColMap('plants').has('p2')).toBe(true);
      expect(getSubMap('plants/p2', 'healthHistory').has('hh2')).toBe(true);
      expect(getColMap('forumPosts').has('fp2')).toBe(true);
      expect(getSubMap('forumPosts/fp2', 'comments').has('c3')).toBe(true);
      expect(getColMap('users').has(otherUid)).toBe(true);
      expect(store.storageFiles.has(`community/${otherUid}/posts/keep.jpg`)).toBe(true);
    });

    it('handles >400 documents in chunked batches without exceeding Firestore 500-write limit', async () => {
      const uid = 'user-1';
      const plants = getColMap('plants');
      for (let i = 0; i < 850; i += 1) {
        plants.set(`plant-${i}`, { userId: uid });
      }

      const result = await executeDurableAccountDeletion({ uid });
      expect(result.status).toBe('completed');
      expect(result.deletedCounts.plants).toBe(850);
      expect(plants.size).toBe(0);
    });

    it('marks job failed on partial failure and completes idempotently on retry', async () => {
      const uid = 'user-1';
      getColMap('plants').set('p1', { userId: uid });
      getColMap('forumPosts').set('fp1', { userId: uid });
      store.storageFiles.set(`community/${uid}/posts/a.jpg`, { name: `community/${uid}/posts/a.jpg` });
      store.failStorageOnce = true;

      await expect(executeDurableAccountDeletion({ uid })).rejects.toThrow(
        'Simulated Storage list failure'
      );

      const failedJob = getColMap('accountDeletionJobs').get(uid);
      expect(failedJob?.status).toBe('failed');
      expect(store.deletedAuthUsers).toEqual([]);
      expect(getColMap('plants').size).toBe(0);
      expect(getColMap('forumPosts').size).toBe(0);

      // Retry should resume, delete storage + auth, and mark completed
      const retryResult = await executeDurableAccountDeletion({ uid });
      expect(retryResult.status).toBe('completed');
      expect(store.deletedAuthUsers).toEqual([uid]);
      expect(store.storageFiles.size).toBe(0);
      expect(getColMap('accountDeletionJobs').get(uid)?.status).toBe('completed');
    });

    it('rejects manipulated user identifiers', async () => {
      await expect(executeDurableAccountDeletion({ uid: '../other-user' })).rejects.toThrow(
        'Invalid user identifier'
      );
    });

    it('fails closed with 503 when Firestore (adminDb) is unavailable', async () => {
      const { firebaseAdmin } = await import('../src/services/firebase-admin');
      const originalDb = firebaseAdmin!.adminDb;
      (firebaseAdmin as any).adminDb = null;
      try {
        await expect(executeDurableAccountDeletion({ uid: 'user-1' })).rejects.toMatchObject({
          statusCode: 503,
          code: 'FIRESTORE_UNAVAILABLE',
        });
      } finally {
        (firebaseAdmin as any).adminDb = originalDb;
      }
    });

    it('fails closed with 503 when Storage (adminStorage) is unavailable and does not mark storage_media complete', async () => {
      const { firebaseAdmin } = await import('../src/services/firebase-admin');
      const originalStorage = firebaseAdmin!.adminStorage;
      (firebaseAdmin as any).adminStorage = null;
      try {
        await expect(executeDurableAccountDeletion({ uid: 'user-1' })).rejects.toMatchObject({
          statusCode: 503,
          code: 'STORAGE_UNAVAILABLE',
        });
        const job = getColMap('accountDeletionJobs').get('user-1');
        expect(job?.status).toBe('failed');
        expect(job?.deletionLocked).toBe(true);
        expect(job?.completedCollections).not.toContain('storage_media');
      } finally {
        (firebaseAdmin as any).adminStorage = originalStorage;
      }
    });

    it('locks/disables Auth account and revokes tokens before cleanup, and anonymizes retained financial records', async () => {
      const uid = 'user-1';
      const otherUid = 'user-2';
      (store as any).authEvents = [];

      getColMap('transactions').set('txn-1', {
        userId: uid,
        userEmail: 'user1@example.com',
        amountPaise: 19900,
        currency: 'INR',
        status: 'captured',
      });
      getColMap('transactions').set('txn-2', {
        userId: otherUid,
        userEmail: 'user2@example.com',
        amountPaise: 19900,
        currency: 'INR',
        status: 'captured',
      });
      getColMap('payments').set('pay-1', { userId: uid, amountPaise: 19900, status: 'captured' });
      getColMap('refunds').set('ref-1', { userId: uid, amountPaise: 19900, status: 'processed' });
      getColMap('order_attempts').set('att-1', { userId: uid, status: 'created' });

      const result = await executeDurableAccountDeletion({ uid, email: 'user1@example.com' });

      expect(result.status).toBe('completed');
      expect(result.retainedCollections).toEqual([
        'transactions',
        'payments',
        'refunds',
        'order_attempts',
      ]);
      expect(result.anonymizedCounts).toEqual({
        transactions: 1,
        payments: 1,
        refunds: 1,
        order_attempts: 1,
      });

      // Auth lock order: disable + revoke tokens MUST precede deleteUser
      expect((store as any).authEvents).toEqual([
        { type: 'updateUser', uid, props: { disabled: true } },
        { type: 'revokeRefreshTokens', uid },
        { type: 'deleteUser', uid },
      ]);

      // Financial records are retained with amount/status intact, PII stripped
      const txn1 = getColMap('transactions').get('txn-1');
      expect(txn1?.userId).toBe('deleted_user');
      expect(txn1?.userEmail).toBeNull();
      expect(txn1?.originalAccountDeleted).toBe(true);
      expect(txn1?.amountPaise).toBe(19900);
      expect(txn1?.retentionPolicy).toBe('statutory_financial_7y');

      // Other user's financial record is untouched
      expect(getColMap('transactions').get('txn-2')?.userId).toBe(otherUid);
      expect(getColMap('transactions').get('txn-2')?.userEmail).toBe('user2@example.com');
    });
  });
});
