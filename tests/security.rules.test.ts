import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import fs from 'node:fs';
import path from 'node:path';

const PROJECT_ID = 'folicue-security-rules-test';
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
  }
);
