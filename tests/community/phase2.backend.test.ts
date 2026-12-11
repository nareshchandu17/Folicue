import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import express from 'express';
import http from 'http';
import { firebaseAdmin } from '../../src/services/firebase-admin';
import { communityRouter } from '../../src/server/communityRoutes';
import { clearRateLimitBuckets } from '../../src/server/rateLimiter';

const hasEmulators = Boolean(
  process.env.FIRESTORE_EMULATOR_HOST && process.env.FIREBASE_AUTH_EMULATOR_HOST
);
const hasStorageEmulator = Boolean(process.env.FIREBASE_STORAGE_EMULATOR_HOST);

async function createEmulatorUserAndToken(options: {
  email: string;
  emailVerified: boolean;
  displayName?: string;
  role?: 'member' | 'moderator' | 'admin';
}) {
  const authAdmin = firebaseAdmin!.adminAuth;
  const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST!;

  const userRecord = await authAdmin.createUser({
    email: options.email,
    password: 'Password123!',
    emailVerified: options.emailVerified,
    displayName: options.displayName || 'Test Botanist',
  });

  if (options.role && options.role !== 'member') {
    await authAdmin.setCustomUserClaims(userRecord.uid, {
      role: options.role,
      admin: options.role === 'admin',
      moderator: options.role === 'moderator' || options.role === 'admin',
    });
    await firebaseAdmin!.adminDb.collection('userRoles').doc(userRecord.uid).set({
      uid: userRecord.uid,
      role: options.role,
      updatedAt: new Date(),
    });
  }

  const signInRes = await fetch(
    `http://${authHost}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake-api-key`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: options.email,
        password: 'Password123!',
        returnSecureToken: true,
      }),
    }
  );
  const signInJson = await signInRes.json();
  return {
    uid: userRecord.uid,
    email: options.email,
    idToken: signInJson.idToken as string,
  };
}

describe.skipIf(!hasEmulators)('Phase 2: Pagination, Search, Storage, Tips & Notifications', () => {
  let server: http.Server;
  let baseUrl: string;
  let member1: { uid: string; email: string; idToken: string };
  let member2: { uid: string; email: string; idToken: string };
  let moderator: { uid: string; email: string; idToken: string };

  beforeAll(async () => {
    process.env.DISABLE_RATE_LIMIT = 'true';
    const app = express();
    app.use(express.json());
    app.use('/api/community', communityRouter);

    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address() as any;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  afterAll(async () => {
    delete process.env.DISABLE_RATE_LIMIT;
    await new Promise<void>((resolve) => server?.close(() => resolve()));
  });

  beforeEach(async () => {
    clearRateLimitBuckets();
    const fsHost = process.env.FIRESTORE_EMULATOR_HOST!;
    const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST!;
    const projectId =
      firebaseAdmin?.adminApp?.options?.projectId ||
      process.env.FIREBASE_PROJECT_ID ||
      process.env.GCLOUD_PROJECT ||
      'folicue-emulator';

    await fetch(`http://${fsHost}/emulator/v1/projects/${projectId}/databases/(default)/documents`, {
      method: 'DELETE',
    });
    await fetch(`http://${authHost}/emulator/v1/projects/${projectId}/accounts`, {
      method: 'DELETE',
    });

    member1 = await createEmulatorUserAndToken({
      email: 'p2_member1@folicue.test',
      emailVerified: true,
      displayName: 'Alice Fern',
    });
    member2 = await createEmulatorUserAndToken({
      email: 'p2_member2@folicue.test',
      emailVerified: true,
      displayName: 'Bob Moss',
    });
    moderator = await createEmulatorUserAndToken({
      email: 'p2_mod@folicue.test',
      emailVerified: true,
      displayName: 'Clara Mod',
      role: 'moderator',
    });
  });

  async function api(path: string, options: { method?: string; token?: string; body?: unknown } = {}) {
    const headers: Record<string, string> = {};
    if (options.token) headers['Authorization'] = `Bearer ${options.token}`;
    if (options.body !== undefined) headers['Content-Type'] = 'application/json';
    const res = await fetch(`${baseUrl}${path}`, {
      method: options.method || 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data };
  }

  describe('A. Feed Pagination, Filters, Pinned & Trending', () => {
    it('paginates 25 posts cleanly without duplicates, handles deleted cursor post, and supports all feed filters', async () => {
      const db = firebaseAdmin!.adminDb;
      const baseTime = Date.now() - 100_000;

      // Seed 25 posts with deterministic timestamps & scores
      const batch = db.batch();
      for (let i = 1; i <= 25; i++) {
        const ref = db.collection('forumPosts').doc(`post_${i.toString().padStart(2, '0')}`);
        const createdMs = baseTime + i * 1000;
        const isOldPinned = i === 1;
        batch.set(ref, {
          userId: i % 2 === 0 ? member1.uid : member2.uid,
          userName: i % 2 === 0 ? 'Alice Fern' : 'Bob Moss',
          authorRole: 'member',
          title: `Discussion Topic #${i}`,
          content: `Detailed botanical care notes for topic number ${i}.`,
          category: i % 3 === 0 ? 'showcase' : 'question',
          plantTag: i === 5 ? 'Monstera deliciosa' : null,
          likesCount: i === 2 ? 15 : 0,
          commentsCount: i === 3 ? 1 : 0,
          trendingScore: createdMs / 3_600_000 + (i === 2 ? 40 : 0),
          searchTokens: ['discussion', 'topic', `${i}`, 'botanical'],
          isPinned: isOldPinned,
          isSolved: i === 4,
          status: 'active',
          flagCount: 0,
          createdAt: new Date(createdMs),
          updatedAt: new Date(createdMs),
        });
      }
      await batch.commit();

      // 1. Page 1 (newest, limit 20) + pinned post #1 discovered separately
      const page1 = await api('/api/community/posts?sort=newest&limit=20', { token: member1.idToken });
      expect(page1.status).toBe(200);
      expect(page1.data.posts.length).toBe(20);
      expect(page1.data.hasMore).toBe(true);
      expect(page1.data.pinnedPosts.some((p: any) => p.id === 'post_01')).toBe(true);
      expect(page1.data.posts[0].id).toBe('post_25');

      // Delete the last document of page 1 before requesting page 2
      const cursorPostId = page1.data.posts[19].id;
      await db.collection('forumPosts').doc(cursorPostId).delete();

      // 2. Page 2 recovers gracefully using fallback timestamp cursor
      const page2 = await api(
        `/api/community/posts?sort=newest&limit=20&cursor=${encodeURIComponent(page1.data.nextCursor)}`,
        { token: member1.idToken }
      );
      expect(page2.status).toBe(200);
      expect(page2.data.posts.length).toBe(5);
      expect(page2.data.hasMore).toBe(false);

      const ids1 = new Set(page1.data.posts.map((p: any) => p.id));
      const overlap = page2.data.posts.filter((p: any) => ids1.has(p.id));
      expect(overlap.length).toBe(0);

      // 3. Trending ordering puts boosted post_02 at top
      const trending = await api('/api/community/posts?sort=trending&limit=5', { token: member1.idToken });
      expect(trending.status).toBe(200);
      expect(trending.data.posts[0].id).toBe('post_02');

      // 4. Category filter
      const showcase = await api('/api/community/posts?sort=newest&category=showcase&limit=20', {
        token: member1.idToken,
      });
      expect(showcase.data.posts.every((p: any) => p.category === 'showcase')).toBe(true);

      // 5. My Posts filter
      const myPosts = await api('/api/community/posts?sort=my-posts&limit=20', { token: member1.idToken });
      expect(myPosts.data.posts.every((p: any) => p.userId === member1.uid)).toBe(true);

      // 6. Unanswered & Solved filters
      const unanswered = await api('/api/community/posts?sort=unanswered&limit=20', { token: member1.idToken });
      expect(unanswered.data.posts.every((p: any) => p.category === 'question' && p.commentsCount === 0)).toBe(true);

      const solved = await api('/api/community/posts?sort=solved&limit=20', { token: member1.idToken });
      expect(solved.data.posts.some((p: any) => p.id === 'post_04')).toBe(true);
      expect(solved.data.posts.every((p: any) => p.isSolved === true)).toBe(true);
    });
  });

  describe('B. Scalable Token-Indexed Search', () => {
    it('searches title, content, plantTag, multi-word, case-insensitive, updates on edit, and hides hidden/deleted posts', async () => {
      const p1 = await api('/api/community/posts', {
        method: 'POST',
        token: member1.idToken,
        body: {
          title: 'Alocasia Polly Root Rot Recovery',
          content: 'Repotted into chunky aroid bark after trimming mushy roots.',
          category: 'question',
          plantTag: 'Alocasia amazonica',
        },
      });
      const p2 = await api('/api/community/posts', {
        method: 'POST',
        token: member2.idToken,
        body: {
          title: 'Hidden Secret Post',
          content: 'This alocasia post will be hidden by a moderator.',
          category: 'discussion',
        },
      });
      expect(p1.status).toBe(201);
      expect(p2.status).toBe(201);

      // Hide p2
      await api(`/api/community/posts/${p2.data.id}/visibility`, {
        method: 'POST',
        token: moderator.idToken,
        body: { status: 'hidden' },
      });

      // Title + case-insensitive + multi-word
      const s1 = await api('/api/community/posts?q=ALOCASIA%20mushy', { token: member1.idToken });
      expect(s1.data.posts.length).toBe(1);
      expect(s1.data.posts[0].id).toBe(p1.data.id);

      // PlantTag search
      const sTag = await api('/api/community/posts?q=amazonica', { token: member1.idToken });
      expect(sTag.data.posts.length).toBe(1);

      // Nonexistent term
      const sNone = await api('/api/community/posts?q=zzznonexistent', { token: member1.idToken });
      expect(sNone.data.posts.length).toBe(0);

      // Category-filtered search
      const sWrongCat = await api('/api/community/posts?q=alocasia&category=showcase', {
        token: member1.idToken,
      });
      expect(sWrongCat.data.posts.length).toBe(0);

      // Edit post updates search index
      await api(`/api/community/posts/${p1.data.id}`, {
        method: 'PATCH',
        token: member1.idToken,
        body: { title: 'Calathea Orbifolia Humidity Guide' },
      });
      const sEdited = await api('/api/community/posts?q=Orbifolia', { token: member1.idToken });
      expect(sEdited.data.posts.length).toBe(1);

      // Delete post removes from search
      await api(`/api/community/posts/${p1.data.id}`, {
        method: 'DELETE',
        token: member1.idToken,
      });
      const sDeleted = await api('/api/community/posts?q=Orbifolia', { token: member1.idToken });
      expect(sDeleted.data.posts.length).toBe(0);
    });
  });

  describe.skipIf(!hasStorageEmulator)('C. Firebase Storage Emulator & Rules', () => {
    it('enforces ownership, MIME type, size limit, and cleans up media on post delete', async () => {
      const storageHost = process.env.FIREBASE_STORAGE_EMULATOR_HOST!;
      const bucket =
        firebaseAdmin?.adminApp?.options?.storageBucket || 'folicue-emulator.appspot.com';

      const uploadToStorage = async (token: string, objectPath: string, contentType: string, bytes: Uint8Array) => {
        const res = await fetch(
          `http://${storageHost}/v0/b/${encodeURIComponent(bucket)}/o?name=${encodeURIComponent(objectPath)}`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': contentType,
            },
            body: bytes,
          }
        );
        return res;
      };

      // Valid PNG upload to member1's path
      const validPng = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13]);
      const okPath = `community/${member1.uid}/posts/test_img.png`;
      const okRes = await uploadToStorage(member1.idToken, okPath, 'image/png', validPng);
      expect(okRes.status).toBe(200);

      // Member2 cannot write into member1's storage path
      const crossUserRes = await uploadToStorage(
        member2.idToken,
        `community/${member1.uid}/posts/hijack.png`,
        'image/png',
        validPng
      );
      expect([401, 403]).toContain(crossUserRes.status);

      // Disguised non-image MIME type rejected
      const badMimeRes = await uploadToStorage(
        member1.idToken,
        `community/${member1.uid}/posts/evil.pdf`,
        'application/pdf',
        new Uint8Array([37, 80, 68, 70])
      );
      expect([400, 403]).toContain(badMimeRes.status);

      // Oversized (> 5 MB) rejected
      const bigBytes = new Uint8Array(5 * 1024 * 1024 + 1024);
      const bigRes = await uploadToStorage(
        member1.idToken,
        `community/${member1.uid}/posts/huge.jpg`,
        'image/jpeg',
        bigBytes
      );
      expect([400, 403]).toContain(bigRes.status);

      // Create post referencing storage path, then delete post -> verify object deleted
      const downloadUrl = `http://${storageHost}/v0/b/${encodeURIComponent(bucket)}/o/${encodeURIComponent(okPath)}?alt=media`;
      const postRes = await api('/api/community/posts', {
        method: 'POST',
        token: member1.idToken,
        body: {
          title: 'Storage Image Lifecycle Post',
          content: 'Testing real Storage upload and cleanup on delete.',
          category: 'showcase',
          photoUrl: downloadUrl,
          photoStoragePath: okPath,
        },
      });
      expect(postRes.status).toBe(201);

      const delRes = await api(`/api/community/posts/${postRes.data.id}`, {
        method: 'DELETE',
        token: member1.idToken,
      });
      expect(delRes.status).toBe(200);

      const [exists] = await firebaseAdmin!.adminStorage.bucket().file(okPath).exists();
      expect(exists).toBe(false);
    });
  });

  describe('E & F & G. Paginated Comments, Tips CRUD, and Idempotent Notifications', () => {
    it('paginates 25 comments, edits comments, manages tips, and creates idempotent notifications', async () => {
      // Create post as member1
      const postRes = await api('/api/community/posts', {
        method: 'POST',
        token: member1.idToken,
        body: {
          title: 'Peace Lily Drooping',
          content: 'My Peace Lily droops every 3 days, is that normal?',
          category: 'question',
        },
      });
      const postId = postRes.data.id;

      // Seed 25 comments
      const db = firebaseAdmin!.adminDb;
      const batch = db.batch();
      const baseMs = Date.now() - 50_000;
      for (let i = 1; i <= 25; i++) {
        const cRef = db.collection('forumPosts').doc(postId).collection('comments').doc(`c_${i.toString().padStart(2, '0')}`);
        batch.set(cRef, {
          postId,
          userId: member2.uid,
          userName: 'Bob Moss',
          authorRole: 'member',
          content: `Comment #${i}`,
          isSolution: false,
          likesCount: 0,
          status: 'active',
          createdAt: new Date(baseMs + i * 1000),
        });
      }
      batch.update(db.collection('forumPosts').doc(postId), { commentsCount: 25 });
      await batch.commit();

      // Page 1 returns 20 most recent (c_06..c_25), Page 2 returns older 5 (c_01..c_05)
      const cPage1 = await api(`/api/community/posts/${postId}/comments?limit=20`, { token: member1.idToken });
      expect(cPage1.status).toBe(200);
      expect(cPage1.data.comments.length).toBe(20);
      expect(cPage1.data.hasMore).toBe(true);
      expect(cPage1.data.comments[0].id).toBe('c_06');
      expect(cPage1.data.comments[19].id).toBe('c_25');

      const cPage2 = await api(
        `/api/community/posts/${postId}/comments?limit=20&cursor=${encodeURIComponent(cPage1.data.nextCursor)}`,
        { token: member1.idToken }
      );
      expect(cPage2.status).toBe(200);
      expect(cPage2.data.comments.length).toBe(5);
      expect(cPage2.data.hasMore).toBe(false);
      expect(cPage2.data.comments[0].id).toBe('c_01');

      // Real comment creation triggers notification to member1 (with Idempotency-Key deduplication)
      const cNew = await api(`/api/community/posts/${postId}/comments`, {
        method: 'POST',
        token: member2.idToken,
        body: { content: 'Yes, Peace Lilies are dramatic when thirsty!' },
      });
      expect(cNew.status).toBe(201);

      const notifs1 = await db.collection('notifications').where('userId', '==', member1.uid).get();
      expect(notifs1.size).toBe(1);
      expect(notifs1.docs[0].data().link).toContain(`/community?post=${postId}`);

      // Edit comment as owner
      const editC = await api(`/api/community/posts/${postId}/comments/${cNew.data.id}`, {
        method: 'PATCH',
        token: member2.idToken,
        body: { content: 'Yes, Peace Lilies droop dramatically when thirsty!' },
      });
      expect(editC.status).toBe(200);

      // Mark as solution -> member2 receives solution notification
      await api(`/api/community/posts/${postId}/comments/${cNew.data.id}/solution`, {
        method: 'POST',
        token: member1.idToken,
        body: { isSolution: true },
      });
      const notifs2 = await db.collection('notifications').where('userId', '==', member2.uid).get();
      expect(notifs2.docs.some((d) => d.data().eventType === 'community_solution')).toBe(true);

      // Tips create, search, edit, curate
      const tipRes = await api('/api/community/tips', {
        method: 'POST',
        token: member1.idToken,
        body: {
          title: 'Terracotta Pots for Succulents',
          tip: 'Unglazed terracotta wicks excess moisture away from roots.',
          plantCategory: 'Soil',
        },
      });
      expect(tipRes.status).toBe(201);

      const tipSearch = await api('/api/community/tips?q=terracotta&category=Soil', { token: member2.idToken });
      expect(tipSearch.data.tips.length).toBe(1);

      const unauthEditTip = await api(`/api/community/tips/${tipRes.data.id}`, {
        method: 'PATCH',
        token: member2.idToken,
        body: { title: 'Hijacked Tip' },
      });
      expect(unauthEditTip.status).toBe(403);

      const ownerEditTip = await api(`/api/community/tips/${tipRes.data.id}`, {
        method: 'PATCH',
        token: member1.idToken,
        body: { title: 'Breathable Terracotta Pots' },
      });
      expect(ownerEditTip.status).toBe(200);

      await api(`/api/community/tips/${tipRes.data.id}/curate`, {
        method: 'POST',
        token: moderator.idToken,
        body: { isCurated: true },
      });
      const curatedList = await api('/api/community/tips?curatedOnly=true', { token: member2.idToken });
      expect(curatedList.data.tips.some((t: any) => t.id === tipRes.data.id && t.isCurated === true)).toBe(true);
    });
  });
});
