import { firebaseAdmin } from '../services/firebase-admin';
import { getAuthoritativeSubscription } from './paymentService';

export const SERVER_FREE_MONTHLY_SCANS = 5;
export const SERVER_PRO_MONTHLY_SCANS = 30;
const SCAN_QUOTAS_COLLECTION = 'scanQuotas';

export class ScanQuotaExceededError extends Error {
  constructor(
    public used: number,
    public limit: number,
    public isPro: boolean,
    public month: string
  ) {
    super(
      `Monthly scan limit reached (${used}/${limit}). Upgrade to Grower for ${SERVER_PRO_MONTHLY_SCANS} scans per month.`
    );
    this.name = 'ScanQuotaExceededError';
  }
}

export type AiFeatureKey = 'chat' | 'speech' | 'transcribe' | 'title';

export const AI_FEATURE_LIMITS: Record<AiFeatureKey, { free: number; pro: number }> = {
  chat: { free: 50, pro: 500 },
  speech: { free: 30, pro: 300 },
  transcribe: { free: 30, pro: 300 },
  title: { free: 50, pro: 500 },
};

export class AiQuotaExceededError extends Error {
  constructor(
    public feature: AiFeatureKey,
    public used: number,
    public limit: number,
    public isPro: boolean,
    public month: string
  ) {
    super(
      `Monthly AI ${feature} limit reached (${used}/${limit}). ${isPro ? 'Please wait until next month.' : 'Upgrade to Grower for higher monthly AI limits.'}`
    );
    this.name = 'AiQuotaExceededError';
  }
}

interface QuotaRecord {
  month: string;
  count: number;
}

const memoryScanQuotas = new Map<string, QuotaRecord>();
const memoryAiFeatureQuotas = new Map<string, QuotaRecord>();

export function getServerMonthKey(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function clearServerScanQuotas(): void {
  memoryScanQuotas.clear();
  memoryAiFeatureQuotas.clear();
}

async function readAuthoritativeCount(uid: string, month: string): Promise<number> {
  const db = firebaseAdmin?.adminDb;
  if (!db) {
    const mem = memoryScanQuotas.get(uid);
    return mem && mem.month === month ? mem.count : 0;
  }

  try {
    const snap = await db.collection(SCAN_QUOTAS_COLLECTION).doc(uid).get();
    const data = snap.exists ? snap.data() : undefined;
    const cloudCount =
      data && data.month === month && typeof data.count === 'number' && data.count >= 0
        ? data.count
        : 0;
    memoryScanQuotas.set(uid, { month, count: cloudCount });
    return cloudCount;
  } catch (err) {
    console.warn('Could not read server scan quota from Firestore:', err);
    const mem = memoryScanQuotas.get(uid);
    return mem && mem.month === month ? mem.count : 0;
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
  const subscription = await getAuthoritativeSubscription(uid);
  const isPro = Boolean(subscription?.isPro);
  const limit = isPro ? SERVER_PRO_MONTHLY_SCANS : SERVER_FREE_MONTHLY_SCANS;

  const db = firebaseAdmin?.adminDb;
  if (!db) {
    const mem = memoryScanQuotas.get(uid);
    const currentCount = mem && mem.month === month ? mem.count : 0;
    if (currentCount >= limit) {
      throw new ScanQuotaExceededError(currentCount, limit, isPro, month);
    }
    const nextCount = currentCount + 1;
    memoryScanQuotas.set(uid, { month, count: nextCount });
    return {
      used: nextCount,
      limit,
      remaining: Math.max(0, limit - nextCount),
      isPro,
      month,
    };
  }

  const quotaRef = db.collection(SCAN_QUOTAS_COLLECTION).doc(uid);
  const nextCount = await db.runTransaction(async (tx) => {
    const snap = await tx.get(quotaRef);
    const data = snap.exists ? snap.data() : undefined;
    const currentCount =
      data && data.month === month && typeof data.count === 'number' && data.count >= 0
        ? data.count
        : 0;

    if (currentCount >= limit) {
      throw new ScanQuotaExceededError(currentCount, limit, isPro, month);
    }

    const updatedCount = currentCount + 1;
    tx.set(
      quotaRef,
      {
        userId: uid,
        month,
        count: updatedCount,
        updatedAt: new Date(),
      },
      { merge: true }
    );
    return updatedCount;
  });

  memoryScanQuotas.set(uid, { month, count: nextCount });

  return {
    used: nextCount,
    limit,
    remaining: Math.max(0, limit - nextCount),
    isPro,
    month,
  };
}

/**
 * Atomically charges monthly AI quota for non-scan expensive endpoints
 * (`chat`, `speech`, `transcribe`, `title`) in server-only `scanQuotas/{uid}`.
 */
export async function consumeAiFeatureQuota(
  uid: string,
  feature: AiFeatureKey
): Promise<{
  feature: AiFeatureKey;
  used: number;
  limit: number;
  remaining: number;
  isPro: boolean;
  month: string;
}> {
  const month = getServerMonthKey();
  const subscription = await getAuthoritativeSubscription(uid);
  const isPro = Boolean(subscription?.isPro);
  const limits = AI_FEATURE_LIMITS[feature];
  const limit = isPro ? limits.pro : limits.free;
  const fieldName = `${feature}Count`;
  const memKey = `${uid}:${feature}`;

  const db = firebaseAdmin?.adminDb;
  if (!db) {
    const mem = memoryAiFeatureQuotas.get(memKey);
    const currentCount = mem && mem.month === month ? mem.count : 0;
    if (currentCount >= limit) {
      throw new AiQuotaExceededError(feature, currentCount, limit, isPro, month);
    }
    const nextCount = currentCount + 1;
    memoryAiFeatureQuotas.set(memKey, { month, count: nextCount });
    return {
      feature,
      used: nextCount,
      limit,
      remaining: Math.max(0, limit - nextCount),
      isPro,
      month,
    };
  }

  const quotaRef = db.collection(SCAN_QUOTAS_COLLECTION).doc(uid);
  const nextCount = await db.runTransaction(async (tx) => {
    const snap = await tx.get(quotaRef);
    const data = snap.exists ? snap.data() : undefined;
    const rawCount = data && data.month === month ? data[fieldName] : 0;
    const currentCount = typeof rawCount === 'number' && rawCount >= 0 ? rawCount : 0;

    if (currentCount >= limit) {
      throw new AiQuotaExceededError(feature, currentCount, limit, isPro, month);
    }

    const updatedCount = currentCount + 1;
    tx.set(
      quotaRef,
      {
        userId: uid,
        month,
        [fieldName]: updatedCount,
        updatedAt: new Date(),
      },
      { merge: true }
    );
    return updatedCount;
  });

  memoryAiFeatureQuotas.set(memKey, { month, count: nextCount });

  return {
    feature,
    used: nextCount,
    limit,
    remaining: Math.max(0, limit - nextCount),
    isPro,
    month,
  };
}
