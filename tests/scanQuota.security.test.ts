import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, setDoc, getDoc, serverTimestamp } from 'firebase/firestore';

const hasFirestoreEmulator = Boolean(process.env.FIRESTORE_EMULATOR_HOST);

describe.skipIf(!hasFirestoreEmulator)('SEC-01 — Firestore Rules: User Allowlist & scanQuotas Lock-Down', () => {
  let testEnv: RulesTestEnvironment;

  beforeAll(async () => {
    const [host, portStr] = process.env.FIRESTORE_EMULATOR_HOST!.split(':');
    testEnv = await initializeTestEnvironment({
      projectId: 'sec01-rules-test',
      firestore: {
        host,
        port: Number(portStr) || 8080,
        rules: fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8'),
      },
    });
  });

  afterAll(async () => {
    if (testEnv) await testEnv.cleanup();
  });

  beforeEach(async () => {
    await testEnv.clearFirestore();
  });

  const authedAlice = () =>
    testEnv.authenticatedContext('alice', {
      email_verified: true,
      email: 'alice@folicue.ai',
    }).firestore();

  it('DENIES client writing scanQuota to users/{uid}', async () => {
    const aliceDb = authedAlice();
    await assertFails(
      setDoc(doc(aliceDb, 'users', 'alice'), {
        userId: 'alice',
        displayName: 'Alice',
        scanQuota: { month: '2026-12', count: 0 },
      })
    );
  });

  it('DENIES client writing entitlement or arbitrary unlisted fields to users/{uid}', async () => {
    const aliceDb = authedAlice();
    await assertFails(
      setDoc(doc(aliceDb, 'users', 'alice'), {
        userId: 'alice',
        isPro: true,
      })
    );
    await assertFails(
      setDoc(doc(aliceDb, 'users', 'alice'), {
        userId: 'alice',
        customBypassField: 'anything',
      })
    );
  });

  it('DENIES all client reads and writes to server-only scanQuotas/{uid}', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'scanQuotas', 'alice'), {
        userId: 'alice',
        month: '2026-12',
        count: 5,
      });
    });

    const aliceDb = authedAlice();
    await assertFails(getDoc(doc(aliceDb, 'scanQuotas', 'alice')));
    await assertFails(
      setDoc(doc(aliceDb, 'scanQuotas', 'alice'), {
        userId: 'alice',
        month: '2026-12',
        count: 0,
      })
    );
  });

  it('ALLOWS client writing allowlisted profile fields with serverTimestamp', async () => {
    const aliceDb = authedAlice();
    await assertSucceeds(
      setDoc(doc(aliceDb, 'users', 'alice'), {
        userId: 'alice',
        displayName: 'Alice Botanist',
        bio: 'Growing ferns indoors',
        location: 'Bengaluru',
        expertise: 'intermediate',
        updatedAt: serverTimestamp(),
      })
    );
  });

  it('ALLOWS scoped fcmToken <= 500 chars and DENIES oversized fcmToken', async () => {
    const aliceDb = authedAlice();
    await assertSucceeds(
      setDoc(
        doc(aliceDb, 'users', 'alice'),
        { fcmToken: 'valid_fcm_token_abc123' },
        { merge: true }
      )
    );
    await assertFails(
      setDoc(
        doc(aliceDb, 'users', 'alice'),
        { fcmToken: 'x'.repeat(501) },
        { merge: true }
      )
    );
  });
});

describe('SEC-01 — Server ScanQuotaService Atomic Transaction Enforcement', () => {
  it('enforces 5-scan free limit atomically in scanQuotas/{uid} and rejects 6th scan with ScanQuotaExceededError', async () => {
    const {
      checkUserScanQuota,
      consumeUserScanQuota,
      clearServerScanQuotas,
      ScanQuotaExceededError,
      SERVER_FREE_MONTHLY_SCANS,
    } = await import('../src/server/scanQuotaService');

    clearServerScanQuotas();
    const uid = `quota_atomic_${Date.now()}`;

    for (let i = 1; i <= SERVER_FREE_MONTHLY_SCANS; i++) {
      const res = await consumeUserScanQuota(uid);
      expect(res.used).toBe(i);
      expect(res.limit).toBe(SERVER_FREE_MONTHLY_SCANS);
    }

    const status = await checkUserScanQuota(uid);
    expect(status.allowed).toBe(false);
    expect(status.remaining).toBe(0);

    await expect(consumeUserScanQuota(uid)).rejects.toBeInstanceOf(ScanQuotaExceededError);
  }, 15000);
});
