import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
  RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
  setLogLevel,
} from 'firebase/firestore';
import fs from 'fs';
import path from 'path';

const PROJECT_ID = 'folicue-rules-test';
const hasFirestoreEmulator = Boolean(process.env.FIRESTORE_EMULATOR_HOST);

describe.skipIf(!hasFirestoreEmulator)('Community Firestore Security Rules', () => {
  let testEnv: RulesTestEnvironment;

  beforeAll(async () => {
    setLogLevel('error');
    const [host, portStr] = (process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080').split(':');
    const rules = fs.readFileSync(path.join(process.cwd(), 'firestore.rules'), 'utf8');
    testEnv = await initializeTestEnvironment({
      projectId: PROJECT_ID,
      firestore: {
        host,
        port: Number(portStr) || 8080,
        rules,
      },
    });
  });

  afterAll(async () => {
    await testEnv?.cleanup();
  });

  beforeEach(async () => {
    await testEnv.clearFirestore();
  });

  function authedDb(uid: string, claims: Record<string, unknown> = {}) {
    return testEnv
      .authenticatedContext(uid, {
        email: `${uid}@folicue.test`,
        email_verified: true,
        ...claims,
      })
      .firestore();
  }

  function unverifiedDb(uid: string) {
    return testEnv
      .authenticatedContext(uid, {
        email: `${uid}@folicue.test`,
        email_verified: false,
      })
      .firestore();
  }

  async function seedPost(postId: string, overrides: Record<string, unknown> = {}) {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'forumPosts', postId), {
        userId: 'author1',
        userName: 'Author One',
        authorRole: 'member',
        title: 'Monstera Leaf Curling',
        content: 'My Monstera leaves are curling inward after repotting.',
        category: 'question',
        likesCount: 0,
        commentsCount: 0,
        isPinned: false,
        isSolved: false,
        status: 'active',
        flagCount: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
        ...overrides,
      });
    });
  }

  it('1. Unauthenticated user cannot create a post', async () => {
    const db = testEnv.unauthenticatedContext().firestore();
    await assertFails(
      setDoc(doc(db, 'forumPosts', 'post1'), {
        userId: 'anon',
        userName: 'Anon',
        title: 'Hello World',
        content: 'Testing unauthenticated post creation.',
        category: 'discussion',
        likesCount: 0,
        commentsCount: 0,
        isPinned: false,
        isSolved: false,
        status: 'active',
        flagCount: 0,
        createdAt: serverTimestamp(),
      })
    );
  });

  it('2. Unverified user cannot perform protected mutations', async () => {
    const db = unverifiedDb('unverified1');
    await assertFails(
      setDoc(doc(db, 'forumPosts', 'post_unverified'), {
        userId: 'unverified1',
        userName: 'Unverified',
        title: 'Unverified Post',
        content: 'Should be rejected because email is not verified.',
        category: 'discussion',
        likesCount: 0,
        commentsCount: 0,
        isPinned: false,
        isSolved: false,
        status: 'active',
        flagCount: 0,
        createdAt: serverTimestamp(),
      })
    );
  });

  it('3. Verified member can create a valid post', async () => {
    const db = authedDb('member1');
    await assertSucceeds(
      setDoc(doc(db, 'forumPosts', 'post_valid'), {
        userId: 'member1',
        userName: 'Member One',
        authorRole: 'member',
        title: 'Best Soil Mix for Calathea',
        content: 'Sharing my airy potting mix recipe for Calathea plants.',
        category: 'tip',
        likesCount: 0,
        commentsCount: 0,
        isPinned: false,
        isSolved: false,
        status: 'active',
        flagCount: 0,
        createdAt: serverTimestamp(),
      })
    );
  });

  it('4. Member cannot pin someone else’s post', async () => {
    await seedPost('post_pin_test');
    const db = authedDb('member2');
    await assertFails(updateDoc(doc(db, 'forumPosts', 'post_pin_test'), { isPinned: true }));
  });

  it('5. Member cannot hide someone else’s post', async () => {
    await seedPost('post_hide_test');
    const db = authedDb('member2');
    await assertFails(updateDoc(doc(db, 'forumPosts', 'post_hide_test'), { status: 'hidden' }));
  });

  it('6. Member cannot alter another person’s comment', async () => {
    await seedPost('post_comment_test');
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'forumPosts', 'post_comment_test', 'comments', 'c1'), {
        postId: 'post_comment_test',
        userId: 'commenter1',
        userName: 'Commenter One',
        content: 'Check for root rot.',
        isSolution: false,
        likesCount: 0,
        status: 'active',
        createdAt: new Date(),
      });
    });

    const db = authedDb('member2');
    await assertFails(
      updateDoc(doc(db, 'forumPosts', 'post_comment_test', 'comments', 'c1'), {
        content: 'Tampered content',
      })
    );
  });

  it('7. Member cannot mark another person’s question as solved', async () => {
    await seedPost('post_solve_test', { userId: 'author1', category: 'question' });
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'forumPosts', 'post_solve_test', 'comments', 'c1'), {
        postId: 'post_solve_test',
        userId: 'commenter1',
        userName: 'Commenter One',
        content: 'Let the top 2 inches dry out.',
        isSolution: false,
        likesCount: 0,
        status: 'active',
        createdAt: new Date(),
      });
    });

    const otherDb = authedDb('member2');
    await assertFails(
      updateDoc(doc(otherDb, 'forumPosts', 'post_solve_test', 'comments', 'c1'), {
        isSolution: true,
      })
    );
    await assertFails(
      updateDoc(doc(otherDb, 'forumPosts', 'post_solve_test'), {
        isSolved: true,
      })
    );
  });

  it('8. Member cannot change report status', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'forumReports', 'rep1'), {
        userId: 'member1',
        targetType: 'post',
        targetId: 'post1',
        postId: 'post1',
        reason: 'spam',
        status: 'pending',
        createdAt: new Date(),
      });
    });

    const db = authedDb('member1');
    await assertFails(updateDoc(doc(db, 'forumReports', 'rep1'), { status: 'actioned' }));
  });

  it('9. Member cannot curate a tip', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'communityTips', 'tip1'), {
        userId: 'member1',
        tip: 'Water your ferns from below to keep foliage dry.',
        isCurated: false,
        upvotes: 0,
        downvotes: 0,
        createdAt: new Date(),
      });
    });

    const db = authedDb('member1');
    await assertFails(updateDoc(doc(db, 'communityTips', 'tip1'), { isCurated: true }));
  });

  it('10. Member cannot modify arbitrary vote counters on tips or posts', async () => {
    await seedPost('post_counter_test');
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'communityTips', 'tip_counter_test'), {
        userId: 'member1',
        tip: 'Mist humidity-loving tropicals in the morning.',
        isCurated: false,
        upvotes: 0,
        downvotes: 0,
        createdAt: new Date(),
      });
    });

    const db = authedDb('member2');
    await assertFails(updateDoc(doc(db, 'forumPosts', 'post_counter_test'), { likesCount: 999 }));
    await assertFails(updateDoc(doc(db, 'communityTips', 'tip_counter_test'), { upvotes: 500 }));
    await assertFails(
      setDoc(doc(db, 'tipVotes', 'member2_tip_counter_test'), {
        userId: 'member2',
        tipId: 'tip_counter_test',
        vote: 'up',
      })
    );
  });

  it('11. Member cannot modify their own moderator role', async () => {
    const db = authedDb('member1');
    await assertFails(setDoc(doc(db, 'userRoles', 'member1'), { role: 'moderator' }));
    await assertFails(setDoc(doc(db, 'admins', 'member1'), { role: 'admin' }));
  });

  it('12. Authorized moderator can moderate content', async () => {
    await seedPost('post_mod_test');
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'userRoles', 'mod1'), {
        uid: 'mod1',
        role: 'moderator',
        revoked: false,
      });
    });
    const modDb = authedDb('mod1', { role: 'moderator', moderator: true });
    await assertSucceeds(updateDoc(doc(modDb, 'forumPosts', 'post_mod_test'), { isPinned: true }));
    await assertSucceeds(updateDoc(doc(modDb, 'forumPosts', 'post_mod_test'), { status: 'hidden' }));
  });

  it('13. Authorized admin can process moderation reports', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'userRoles', 'admin1'), {
        uid: 'admin1',
        role: 'admin',
        revoked: false,
      });
      await setDoc(doc(ctx.firestore(), 'forumReports', 'rep_admin'), {
        userId: 'member1',
        targetType: 'post',
        targetId: 'post1',
        postId: 'post1',
        reason: 'spam',
        status: 'pending',
        createdAt: new Date(),
      });
    });

    const adminDb = authedDb('admin1', { role: 'admin', admin: true });
    await assertSucceeds(
      updateDoc(doc(adminDb, 'forumReports', 'rep_admin'), {
        status: 'actioned',
        reviewedBy: 'admin1',
      })
    );
  });

  it('14. Authors retain their permitted ownership actions & hidden posts are protected', async () => {
    await seedPost('post_owner_test', { userId: 'author1', status: 'active' });
    await seedPost('post_hidden_test', { userId: 'author1', status: 'hidden' });

    const authorDb = authedDb('author1');
    const otherDb = authedDb('member2');

    // Other member cannot read hidden post
    await assertFails(getDoc(doc(otherDb, 'forumPosts', 'post_hidden_test')));
    // Author can read their own hidden post and edit/delete their own post
    await assertSucceeds(getDoc(doc(authorDb, 'forumPosts', 'post_hidden_test')));
    await assertSucceeds(
      updateDoc(doc(authorDb, 'forumPosts', 'post_owner_test'), {
        title: 'Updated Monstera Title',
      })
    );
    await assertSucceeds(deleteDoc(doc(authorDb, 'forumPosts', 'post_owner_test')));
  });
});
