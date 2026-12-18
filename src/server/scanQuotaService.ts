import { firebaseAdmin } from '../services/firebase-admin';
import { getAuthoritativeSubscription } from './paymentService';

export const SERVER_FREE_MONTHLY_SCANS = 5;
export const SERVER_PRO_MONTHLY_SCANS = 30;

interface QuotaRecord {
  month: string;
  count: number;
}

const memoryScanQuotas = new Map<string, QuotaRecord>();

export function getServerMonthKey(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function clearServerScanQuotas(): void {
  memoryScanQuotas.clear();
}

async function readAuthoritativeCount(uid: string, month: string): Promise<number> {
  const mem = memoryScanQuotas.get(uid);
  const memCount = mem && mem.month === month ? mem.count : 0;

  if (!firebaseAdmin?.adminDb) {
    return memCount;
  }

  try {
    const snap = await firebaseAdmin.adminDb.collection('users').doc(uid).get();
    const data = snap.exists ? snap.data() : undefined;
    const cloud = data?.scanQuota;
    const cloudCount =
      cloud && cloud.month === month && typeof cloud.count === 'number' && cloud.count >= 0
        ? cloud.count
        : 0;
    const resolved = Math.max(memCount, cloudCount);
    memoryScanQuotas.set(uid, { month, count: resolved });
    return resolved;
  } catch (err) {
    console.warn('Could not read server scan quota from Firestore (using memory):', err);
    return memCount;
  }
}

export async function checkUserScanQuota(uid: string): Promise<{
  allowed: boolean;
  used: number;
  limit: number;
  remaining: number;
  isPro: boolean;
  month: string;
}> {
  const month = getServerMonthKey();
  const [subscription, used] = await Promise.all([
    getAuthoritativeSubscription(uid),
    readAuthoritativeCount(uid, month),
  ]);

  const isPro = Boolean(subscription?.isPro);
  const limit = isPro ? SERVER_PRO_MONTHLY_SCANS : SERVER_FREE_MONTHLY_SCANS;
  const remaining = Math.max(0, limit - used);

  return {
    allowed: used < limit,
    used,
    limit,
    remaining,
    isPro,
    month,
  };
}

export async function consumeUserScanQuota(uid: string): Promise<{
  used: number;
  limit: number;
  remaining: number;
  isPro: boolean;
  month: string;
}> {
  const month = getServerMonthKey();
  const [subscription, currentUsed] = await Promise.all([
    getAuthoritativeSubscription(uid),
    readAuthoritativeCount(uid, month),
  ]);

  const isPro = Boolean(subscription?.isPro);
  const limit = isPro ? SERVER_PRO_MONTHLY_SCANS : SERVER_FREE_MONTHLY_SCANS;
  const nextCount = currentUsed + 1;

  memoryScanQuotas.set(uid, { month, count: nextCount });

  if (firebaseAdmin?.adminDb) {
    try {
      await firebaseAdmin.adminDb
        .collection('users')
        .doc(uid)
        .set(
          {
            userId: uid,
            scanQuota: { month, count: nextCount },
            updatedAt: new Date(),
          },
          { merge: true }
        );
    } catch (err) {
      console.warn('Could not persist server scan quota to Firestore (memory updated):', err);
    }
  }

  return {
    used: nextCount,
    limit,
    remaining: Math.max(0, limit - nextCount),
    isPro,
    month,
  };
}
