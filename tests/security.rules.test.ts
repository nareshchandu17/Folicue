import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { deleteObject, ref as storageRef, uploadString } from 'firebase/storage';
import fs from 'node:fs';
import path from 'node:path';

const PROJECT_ID = process.env.GCLOUD_PROJECT || 'demo-no-project';
const hasFirestoreEmulator = Boolean(process.env.FIRESTORE_EMULATOR_HOST);

describe.skipIf(!hasFirestoreEmulator)(
  'Release-Blocking Firebase Security Rules (Firestore & Storage)',
  () => {
    let testEnv: RulesTestEnvironment;

    beforeAll(async () => {
      const [host, portStr] = (process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080').split(':');
      const firestoreRules = fs.readFileSync(path.join(process.cwd(), 'firestore.rules'), 'utf8');
      const storageRulesPath = path.join(process.cwd(), 'storage.rules');
      const storageRules = fs.existsSync(storageRulesPath)
        ? fs.readFileSync(storageRulesPath, 'utf8')
        : undefined;

      testEnv = await initializeTestEnvironment({
        projectId: PROJECT_ID,
        firestore: {
          host,
          port: Number(portStr) || 8080,
          rules: firestoreRules,
        },
        ...(storageRules && process.env.FIREBASE_STORAGE_EMULATOR_HOST
          ? {
              storage: {
                host: process.env.FIREBASE_STORAGE_EMULATOR_HOST.split(':')[0],
                port: Number(process.env.FIREBASE_STORAGE_EMULATOR_HOST.split(':')[1]) || 9199,
                rules: storageRules,
              },
            }
          : {}),
      });
    });

    afterAll(async () => {
      await testEnv?.cleanup();
    });

    beforeEach(async () => {
      await testEnv.clearFirestore();
    });

    function verifiedDb(uid: string) {
      return testEnv
        .authenticatedContext(uid, { email: `${uid}@folicue.test`, email_verified: true })
        .firestore();
    }

    it('denies user writing scanQuota to own profile', async () => {
      const db = verifiedDb('user_1');
      await assertFails(
        setDoc(doc(db, 'users', 'user_1'), {
          userId: 'user_1',
          displayName: 'Grower',
          scanQuota: { month: '2026-12', count: 0 },
        })
      );
    });

    it('denies user attempting to modify isPro or subscription on own profile', async () => {
      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        await setDoc(doc(ctx.firestore(), 'users', 'user_1'), {
          userId: 'user_1',
          displayName: 'Grower',
        });
      });

      const db = verifiedDb('user_1');
      await assertFails(updateDoc(doc(db, 'users', 'user_1'), { isPro: true }));
      await assertFails(
        setDoc(doc(db, 'subscriptions', 'user_1'), { isPro: true, status: 'active' })
      );
    });

    it('denies client reads and writes to server-only scanQuotas/{uid}', async () => {
      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        await setDoc(doc(ctx.firestore(), 'scanQuotas', 'user_1'), {
          userId: 'user_1',
          month: '2026-12',
          count: 5,
        });
      });

      const db = verifiedDb('user_1');
      await assertFails(getDoc(doc(db, 'scanQuotas', 'user_1')));
      await assertFails(setDoc(doc(db, 'scanQuotas', 'user_1'), { count: 0 }));
    });

    it('allows valid profile + fcmToken merge updates while keeping strict allowlist', async () => {
      const db = verifiedDb('user_1');
      await assertSucceeds(
        setDoc(doc(db, 'users', 'user_1'), {
          userId: 'user_1',
          displayName: 'Grower',
          updatedAt: serverTimestamp(),
        })
      );
      await assertSucceeds(
        setDoc(doc(db, 'users', 'user_1'), { fcmToken: 'fcm_token_valid_123' }, { merge: true })
      );
    });

    it('denies user accessing another user private plant (IDOR)', async () => {
      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        await setDoc(doc(ctx.firestore(), 'plants', 'plant_private_1'), {
          userId: 'owner_1',
          name: 'Monstera',
          scientificName: 'Monstera deliciosa',
          createdAt: serverTimestamp(),
        });
      });

      const attackerDb = verifiedDb('attacker_2');
      await assertFails(getDoc(doc(attackerDb, 'plants', 'plant_private_1')));
      await assertFails(updateDoc(doc(attackerDb, 'plants', 'plant_private_1'), { nickname: 'Hacked' }));
    });

    it('rejects stale admin/moderator custom claims in Firestore when userRoles/{uid} is revoked, downgraded, or deleted', async () => {
      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        await setDoc(doc(ctx.firestore(), 'forumPosts', 'post_stale_test'), {
          userId: 'author1',
          userName: 'Author One',
          authorRole: 'member',
          title: 'Stale Claim Test',
          content: 'Testing that revoked or deleted roles cannot moderate.',
          category: 'question',
          likesCount: 0,
          commentsCount: 0,
          isPinned: false,
          isSolved: false,
          status: 'active',
          flagCount: 0,
          createdAt: new Date(),
        });
        // Revoked admin
        await setDoc(doc(ctx.firestore(), 'userRoles', 'revoked_admin'), {
          uid: 'revoked_admin',
          role: 'admin',
          revoked: true,
        });
        // Downgraded moderator
        await setDoc(doc(ctx.firestore(), 'userRoles', 'downgraded_mod'), {
          uid: 'downgraded_mod',
          role: 'member',
          revoked: false,
        });
        // Legacy admins doc only (retired)
        await setDoc(doc(ctx.firestore(), 'admins', 'legacy_admin'), { uid: 'legacy_admin' });
      });

      const staleClaims = {
        email_verified: true,
        role: 'admin',
        admin: true,
        moderator: true,
      };

      const revokedDb = testEnv
        .authenticatedContext('revoked_admin', { ...staleClaims, email: 'revoked@folicue.test' })
        .firestore();
      await assertFails(updateDoc(doc(revokedDb, 'forumPosts', 'post_stale_test'), { isPinned: true }));

      const downgradedDb = testEnv
        .authenticatedContext('downgraded_mod', { ...staleClaims, email: 'down@folicue.test' })
        .firestore();
      await assertFails(updateDoc(doc(downgradedDb, 'forumPosts', 'post_stale_test'), { status: 'hidden' }));

      const deletedRoleDb = testEnv
        .authenticatedContext('deleted_role_user', { ...staleClaims, email: 'del@folicue.test' })
        .firestore();
      await assertFails(updateDoc(doc(deletedRoleDb, 'forumPosts', 'post_stale_test'), { isPinned: true }));

      const legacyAdminDb = testEnv
        .authenticatedContext('legacy_admin', { ...staleClaims, email: 'legacy@folicue.test' })
        .firestore();
      await assertFails(updateDoc(doc(legacyAdminDb, 'forumPosts', 'post_stale_test'), { isPinned: true }));
    });

    it.skipIf(!process.env.FIREBASE_STORAGE_EMULATOR_HOST)(
      'enforces authoritative userRoles/{uid} in Storage rules and rejects stale moderator/admin claims',
      async () => {
        const assetPath = 'community/author1/posts/leaf.jpg';
        await testEnv.withSecurityRulesDisabled(async (ctx) => {
          const st = ctx.storage();
          await uploadString(storageRef(st, assetPath), 'fakejpegbytes', 'raw', {
            contentType: 'image/jpeg',
          });
          await setDoc(doc(ctx.firestore(), 'userRoles', 'mod_active'), {
            uid: 'mod_active',
            role: 'moderator',
            revoked: false,
          });
          await setDoc(doc(ctx.firestore(), 'userRoles', 'mod_revoked'), {
            uid: 'mod_revoked',
            role: 'moderator',
            revoked: true,
          });
        });

        const staleClaims = {
          email_verified: true,
          role: 'admin',
          admin: true,
          moderator: true,
        };

        // Revoked moderator with stale claims -> DENIED
        const revokedStorage = testEnv
          .authenticatedContext('mod_revoked', { ...staleClaims, email: 'r@folicue.test' })
          .storage();
        await assertFails(deleteObject(storageRef(revokedStorage, assetPath)));

        // Deleted userRoles doc with stale claims -> DENIED
        const deletedStorage = testEnv
          .authenticatedContext('mod_deleted', { ...staleClaims, email: 'd@folicue.test' })
          .storage();
        await assertFails(deleteObject(storageRef(deletedStorage, assetPath)));

        // Active moderator in userRoles -> ALLOWED
        const activeStorage = testEnv
          .authenticatedContext('mod_active', { email_verified: true, email: 'a@folicue.test' })
          .storage();
        await assertSucceeds(deleteObject(storageRef(activeStorage, assetPath)));
      }
    );
  }
);
