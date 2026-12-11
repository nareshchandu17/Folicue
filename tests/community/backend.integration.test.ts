import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import express from 'express';
import http from 'http';
import { firebaseAdmin } from '../../src/services/firebase-admin';
import { communityRouter } from '../../src/server/communityRoutes';
import { authenticateUser } from '../../src/server/authMiddleware';

const hasEmulators = Boolean(
  process.env.FIRESTORE_EMULATOR_HOST && process.env.FIREBASE_AUTH_EMULATOR_HOST
);

async function createEmulatorUserAndToken(options: {
  email: string;
  password?: string;
  emailVerified: boolean;
  displayName?: string;
  role?: 'member' | 'moderator' | 'admin';
}) {
  const authAdmin = firebaseAdmin!.adminAuth;
  const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST!;

  const userRecord = await authAdmin.createUser({
    email: options.email,
    password: options.password || 'Password123!',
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
        password: options.password || 'Password123!',
        returnSecureToken: true,
      }),
    }
  );
  const signInJson = await signInRes.json();
  if (!signInRes.ok || !signInJson.idToken) {
    throw new Error(`Failed to sign in emulator user: ${JSON.stringify(signInJson)}`);
  }

  return {
    uid: userRecord.uid,
    email: options.email,
    idToken: signInJson.idToken as string,
  };
}

describe('Fail-Closed Production Auth Middleware', () => {
  it('never falls back to permissive token decoding when NODE_ENV is production', async () => {
    const prevEnv = process.env.NODE_ENV;
    const prevAllow = process.env.ALLOW_INSECURE_DEV_AUTH;
    process.env.NODE_ENV = 'production';
    process.env.ALLOW_INSECURE_DEV_AUTH = 'true';

    // Temporarily test authenticateUser with a forged unsigned JWT-like token
    const fakeHeader = Buffer.from(JSON.stringify({ alg: 'none' })).toString('base64');
    const fakePayload = Buffer.from(JSON.stringify({ uid: 'hacker', email: 'nareshchandu27@gmail.com' })).toString('base64');
    const forgedJwt = `${fakeHeader}.${fakePayload}.sig`;

    const req = {
      headers: { authorization: `Bearer ${forgedJwt}` },
    } as any;
    let statusCode = 0;
    let jsonBody: any = null;
    const res = {
      status(code: number) {
        statusCode = code;
        return this;
      },
      json(body: any) {
        jsonBody = body;
        return this;
      },
    } as any;

    let nextCalled = false;
    await authenticateUser(req, res, () => {
      nextCalled = true;
    });

    process.env.NODE_ENV = prevEnv;
    if (prevAllow === undefined) delete process.env.ALLOW_INSECURE_DEV_AUTH;
    else process.env.ALLOW_INSECURE_DEV_AUTH = prevAllow;

    expect(nextCalled).toBe(false);
    expect([401, 503]).toContain(statusCode);
    expect(jsonBody?.error).toBeTruthy();
  });
});

describe.skipIf(!hasEmulators)('Community Backend Integration & Transaction Tests', () => {
  let server: http.Server;
  let baseUrl: string;

  let member1: { uid: string; email: string; idToken: string };
  let member2: { uid: string; email: string; idToken: string };
  let unverifiedUser: { uid: string; email: string; idToken: string };
  let moderatorUser: { uid: string; email: string; idToken: string };
  let adminUser: { uid: string; email: string; idToken: string };

  beforeAll(async () => {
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
    await new Promise<void>((resolve) => server?.close(() => resolve()));
  });

  beforeEach(async () => {
    // Clear Firestore & Auth emulators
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
      email: 'member1@folicue.test',
      emailVerified: true,
      displayName: 'Member One',
    });
    member2 = await createEmulatorUserAndToken({
      email: 'member2@folicue.test',
      emailVerified: true,
      displayName: 'Member Two',
    });
    unverifiedUser = await createEmulatorUserAndToken({
      email: 'unverified@folicue.test',
      emailVerified: false,
      displayName: 'Unverified User',
    });
    moderatorUser = await createEmulatorUserAndToken({
      email: 'mod@folicue.test',
      emailVerified: true,
      displayName: 'Mod Botanist',
      role: 'moderator',
    });
    adminUser = await createEmulatorUserAndToken({
      email: 'admin@folicue.test',
      emailVerified: true,
      displayName: 'Admin Botanist',
      role: 'admin',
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

  describe('B. Authentication, Validation & Authorization', () => {
    it('returns 401 for missing or invalid tokens', async () => {
      const missing = await api('/api/community/posts', {
        method: 'POST',
        body: { title: 'Test', content: 'Testing missing token', category: 'discussion' },
      });
      expect(missing.status).toBe(401);

      const invalid = await api('/api/community/posts', {
        method: 'POST',
        token: 'not-a-valid-firebase-token',
        body: { title: 'Test', content: 'Testing invalid token', category: 'discussion' },
      });
      expect(invalid.status).toBe(401);
    });

    it('rejects unverified accounts with 403', async () => {
      const res = await api('/api/community/posts', {
        method: 'POST',
        token: unverifiedUser.idToken,
        body: {
          title: 'Unverified Attempt',
          content: 'This should be blocked because email is unverified.',
          category: 'discussion',
        },
      });
      expect(res.status).toBe(403);
    });

    it('returns 400 on invalid request bodies and 404 on missing records', async () => {
      const badPost = await api('/api/community/posts', {
        method: 'POST',
        token: member1.idToken,
        body: { title: 'Hi', content: 'short', category: 'invalid-cat' },
      });
      expect(badPost.status).toBe(400);

      const missingPost = await api('/api/community/posts/nonexistent_id/like', {
        method: 'POST',
        token: member1.idToken,
      });
      expect(missingPost.status).toBe(404);
    });

    it('enforces 403 on unauthorized moderation and tip curation', async () => {
      const postRes = await api('/api/community/posts', {
        method: 'POST',
        token: member1.idToken,
        body: {
          title: 'Fern Fronds Turning Brown',
          content: 'Looking for humidity advice for my Boston fern.',
          category: 'question',
        },
      });
      expect(postRes.status).toBe(201);
      const postId = postRes.data.id;

      const pinAttempt = await api(`/api/community/posts/${postId}/pin`, {
        method: 'POST',
        token: member2.idToken,
        body: { isPinned: true },
      });
      expect(pinAttempt.status).toBe(403);

      const hideAttempt = await api(`/api/community/posts/${postId}/visibility`, {
        method: 'POST',
        token: member2.idToken,
        body: { status: 'hidden' },
      });
      expect(hideAttempt.status).toBe(403);

      const tipRes = await api('/api/community/tips', {
        method: 'POST',
        token: member1.idToken,
        body: {
          title: 'Bottom Watering',
          tip: 'Place pots in a tray of water for 20 minutes.',
          plantCategory: 'Watering',
        },
      });
      expect(tipRes.status).toBe(201);

      const curateAttempt = await api(`/api/community/tips/${tipRes.data.id}/curate`, {
        method: 'POST',
        token: member1.idToken,
        body: { isCurated: true },
      });
      expect(curateAttempt.status).toBe(403);

      const modCurate = await api(`/api/community/tips/${tipRes.data.id}/curate`, {
        method: 'POST',
        token: moderatorUser.idToken,
        body: { isCurated: true },
      });
      expect(modCurate.status).toBe(200);
      expect(modCurate.data.isCurated).toBe(true);
    });

    it('allows admins to provision and revoke moderator roles', async () => {
      const nonAdminAttempt = await api('/api/community/roles', {
        method: 'POST',
        token: member1.idToken,
        body: { targetUid: member2.uid, role: 'moderator' },
      });
      expect(nonAdminAttempt.status).toBe(403);

      const grantRes = await api('/api/community/roles', {
        method: 'POST',
        token: adminUser.idToken,
        body: { targetUid: member2.uid, role: 'moderator' },
      });
      expect(grantRes.status).toBe(200);
      expect(grantRes.data.role).toBe('moderator');

      const roleDoc = await firebaseAdmin!.adminDb.collection('userRoles').doc(member2.uid).get();
      expect(roleDoc.data()?.role).toBe('moderator');
    });
  });

  describe('C. Transaction & Concurrency Guarantees', () => {
    it('prevents duplicate likes and maintains accurate counts under concurrent requests', async () => {
      const postRes = await api('/api/community/posts', {
        method: 'POST',
        token: member1.idToken,
        body: {
          title: 'Concurrency Test Post',
          content: 'Testing transaction safety on concurrent like toggles.',
          category: 'discussion',
        },
      });
      const postId = postRes.data.id;

      // Two users concurrently like the same post
      const [like1, like2] = await Promise.all([
        api(`/api/community/posts/${postId}/like`, { method: 'POST', token: member1.idToken }),
        api(`/api/community/posts/${postId}/like`, { method: 'POST', token: member2.idToken }),
      ]);
      expect(like1.status).toBe(200);
      expect(like2.status).toBe(200);

      let postDoc = await firebaseAdmin!.adminDb.collection('forumPosts').doc(postId).get();
      expect(postDoc.data()?.likesCount).toBe(2);

      // Member1 toggles off
      const unlike1 = await api(`/api/community/posts/${postId}/like`, {
        method: 'POST',
        token: member1.idToken,
      });
      expect(unlike1.data.liked).toBe(false);
      expect(unlike1.data.likesCount).toBe(1);

      postDoc = await firebaseAdmin!.adminDb.collection('forumPosts').doc(postId).get();
      expect(postDoc.data()?.likesCount).toBe(1);
    });

    it('enforces one vote per user on tips, switching vote types, and toggling off', async () => {
      const tipRes = await api('/api/community/tips', {
        method: 'POST',
        token: member1.idToken,
        body: {
          title: 'Perlite Ratio',
          tip: 'Mix 30% perlite into indoor potting soil for drainage.',
          plantCategory: 'Soil',
        },
      });
      const tipId = tipRes.data.id;

      // Upvote
      const up = await api(`/api/community/tips/${tipId}/vote`, {
        method: 'POST',
        token: member2.idToken,
        body: { type: 'up' },
      });
      expect(up.status).toBe(200);
      expect(up.data).toMatchObject({ userVote: 'up', upvotes: 1, downvotes: 0 });

      // Switch to downvote
      const sw = await api(`/api/community/tips/${tipId}/vote`, {
        method: 'POST',
        token: member2.idToken,
        body: { type: 'down' },
      });
      expect(sw.status).toBe(200);
      expect(sw.data).toMatchObject({ userVote: 'down', upvotes: 0, downvotes: 1 });

      // Click downvote again to remove vote
      const rm = await api(`/api/community/tips/${tipId}/vote`, {
        method: 'POST',
        token: member2.idToken,
        body: { type: 'down' },
      });
      expect(rm.status).toBe(200);
      expect(rm.data).toMatchObject({ userVote: null, upvotes: 0, downvotes: 0 });
    });

    it('atomically updates comment counts and enforces single accepted solution', async () => {
      const postRes = await api('/api/community/posts', {
        method: 'POST',
        token: member1.idToken,
        body: {
          title: 'Yellowing Lower Leaves on Pothos',
          content: 'Lower leaves are turning yellow one by one. What should I check?',
          category: 'question',
        },
      });
      const postId = postRes.data.id;

      const c1 = await api(`/api/community/posts/${postId}/comments`, {
        method: 'POST',
        token: member2.idToken,
        body: { content: 'Check if the soil is staying soggy at the bottom.' },
      });
      const c2 = await api(`/api/community/posts/${postId}/comments`, {
        method: 'POST',
        token: moderatorUser.idToken,
        body: { content: 'Also inspect for root-bound pots.' },
      });
      expect(c1.status).toBe(201);
      expect(c2.status).toBe(201);

      let postSnap = await firebaseAdmin!.adminDb.collection('forumPosts').doc(postId).get();
      expect(postSnap.data()?.commentsCount).toBe(2);

      // Non-author cannot mark solution
      const badSolve = await api(`/api/community/posts/${postId}/comments/${c1.data.id}/solution`, {
        method: 'POST',
        token: member2.idToken,
        body: { isSolution: true },
      });
      expect(badSolve.status).toBe(403);

      // Author marks c1, then switches to c2 -> only c2 should be isSolution: true
      await api(`/api/community/posts/${postId}/comments/${c1.data.id}/solution`, {
        method: 'POST',
        token: member1.idToken,
        body: { isSolution: true },
      });
      await api(`/api/community/posts/${postId}/comments/${c2.data.id}/solution`, {
        method: 'POST',
        token: member1.idToken,
        body: { isSolution: true },
      });

      const c1Snap = await firebaseAdmin!.adminDb
        .collection('forumPosts')
        .doc(postId)
        .collection('comments')
        .doc(c1.data.id)
        .get();
      const c2Snap = await firebaseAdmin!.adminDb
        .collection('forumPosts')
        .doc(postId)
        .collection('comments')
        .doc(c2.data.id)
        .get();
      expect(c1Snap.data()?.isSolution).toBe(false);
      expect(c2Snap.data()?.isSolution).toBe(true);

      // Delete c1 and verify count decrements atomically
      const del = await api(`/api/community/posts/${postId}/comments/${c1.data.id}`, {
        method: 'DELETE',
        token: member2.idToken,
      });
      expect(del.status).toBe(200);
      postSnap = await firebaseAdmin!.adminDb.collection('forumPosts').doc(postId).get();
      expect(postSnap.data()?.commentsCount).toBe(1);
    });

    it('prevents duplicate pending reports and processes moderation atomically', async () => {
      const postRes = await api('/api/community/posts', {
        method: 'POST',
        token: member1.idToken,
        body: {
          title: 'Suspicious Link Post',
          content: 'Check out this random gardening guide for indoor herbs.',
          category: 'discussion',
        },
      });
      const postId = postRes.data.id;

      const rep1 = await api('/api/community/reports', {
        method: 'POST',
        token: member2.idToken,
        body: {
          targetType: 'post',
          targetId: postId,
          postId,
          reason: 'spam',
        },
      });
      expect(rep1.status).toBe(201);

      const dupRep = await api('/api/community/reports', {
        method: 'POST',
        token: member2.idToken,
        body: {
          targetType: 'post',
          targetId: postId,
          postId,
          reason: 'spam',
        },
      });
      expect(dupRep.status).toBe(409);

      const procRes = await api(`/api/community/reports/${rep1.data.id}/process`, {
        method: 'POST',
        token: moderatorUser.idToken,
        body: { status: 'actioned', moderationAction: 'hide' },
      });
      expect(procRes.status).toBe(200);

      const postSnap = await firebaseAdmin!.adminDb.collection('forumPosts').doc(postId).get();
      const repSnap = await firebaseAdmin!.adminDb.collection('forumReports').doc(rep1.data.id).get();
      expect(postSnap.data()?.status).toBe('hidden');
      expect(repSnap.data()?.status).toBe('actioned');
    });
  });
});
