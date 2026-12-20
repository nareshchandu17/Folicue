import crypto from 'node:crypto';
import { firebaseAdmin } from '../services/firebase-admin';
import { getAuthoritativeSubscription } from './paymentService';

export const SERVER_FREE_MONTHLY_SCANS = 5;
export const SERVER_PRO_MONTHLY_SCANS = 30;
const SCAN_QUOTAS_COLLECTION = 'scanQuotas';
const RESERVATIONS_SUBCOLLECTION = 'reservations';
const RESERVATION_TTL_MS = 5 * 60 * 1000; // 5 minutes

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
  reservedCount: number;
}

interface MemoryReservation {
  uid: string;
  month: string;
  status: 'reserved' | 'committed' | 'released';
  createdAtMs: number;
}

const memoryScanQuotas = new Map<string, QuotaRecord>();
const memoryReservations = new Map<string, MemoryReservation>();
const memoryAiFeatureQuotas = new Map<string, { month: string; count: number }>();

export function getServerMonthKey(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function clearServerScanQuotas(): void {
  memoryScanQuotas.clear();
  memoryReservations.clear();
  memoryAiFeatureQuotas.clear();
}

async function readAuthoritativeUsage(
  uid: string,
  month: string
): Promise<{ count: number; reservedCount: number }> {
  const db = firebaseAdmin?.adminDb;
  if (!db) {
    const mem = memoryScanQuotas.get(uid);
    return mem && mem.month === month
      ? { count: mem.count, reservedCount: mem.reservedCount }
      : { count: 0, reservedCount: 0 };
  }

  try {
    const snap = await db.collection(SCAN_QUOTAS_COLLECTION).doc(uid).get();
    const data = snap.exists ? snap.data() : undefined;
    const count =
      data && data.month === month && typeof data.count === 'number' && data.count >= 0
        ? data.count
        : 0;
    const reservedCount =
      data &&
      data.month === month &&
      typeof data.reservedCount === 'number' &&
      data.reservedCount >= 0
        ? data.reservedCount
        : 0;
    memoryScanQuotas.set(uid, { month, count, reservedCount });
    return { count, reservedCount };
  } catch (err) {
    console.warn('Could not read server scan quota from Firestore:', err);
    const mem = memoryScanQuotas.get(uid);
    return mem && mem.month === month
      ? { count: mem.count, reservedCount: mem.reservedCount }
      : { count: 0, reservedCount: 0 };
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
  const [subscription, usage] = await Promise.all([
    getAuthoritativeSubscription(uid),
    readAuthoritativeUsage(uid, month),
  ]);

  const isPro = Boolean(subscription?.isPro);
  const limit = isPro ? SERVER_PRO_MONTHLY_SCANS : SERVER_FREE_MONTHLY_SCANS;
  const effectiveUsed = usage.count + usage.reservedCount;
  const remaining = Math.max(0, limit - effectiveUsed);

  return {
    allowed: effectiveUsed < limit,
    used: effectiveUsed,
    limit,
    remaining,
    isPro,
    month,
  };
}

export interface ScanReservationResult {
  reservationId: string;
  used: number;
  reserved: number;
  limit: number;
  remaining: number;
  isPro: boolean;
  month: string;
}

/**
 * Atomically reserves 1 scan quota slot BEFORE calling Gemini.
 * Idempotent for a given `reservationId`: repeated calls with the same
 * `reservationId` return the existing reservation without double-counting.
 */
export async function reserveUserScanQuota(
  uid: string,
  providedReservationId?: string
): Promise<ScanReservationResult> {
  const month = getServerMonthKey();
  const subscription = await getAuthoritativeSubscription(uid);
  const isPro = Boolean(subscription?.isPro);
  const limit = isPro ? SERVER_PRO_MONTHLY_SCANS : SERVER_FREE_MONTHLY_SCANS;
  const reservationId =
    providedReservationId && /^[a-zA-Z0-9_-]{8,128}$/.test(providedReservationId)
      ? providedReservationId
      : crypto.randomUUID();
  const nowMs = Date.now();

  const db = firebaseAdmin?.adminDb;
  if (!db) {
    const existingRes = memoryReservations.get(`${uid}:${reservationId}`);
    const mem = memoryScanQuotas.get(uid);
    const count = mem && mem.month === month ? mem.count : 0;
    const reservedCount = mem && mem.month === month ? mem.reservedCount : 0;

    if (existingRes && existingRes.status !== 'released') {
      return {
        reservationId,
        used: count,
        reserved: reservedCount,
        limit,
        remaining: Math.max(0, limit - (count + reservedCount)),
        isPro,
        month,
      };
    }

    if (count + reservedCount >= limit) {
      throw new ScanQuotaExceededError(count + reservedCount, limit, isPro, month);
    }

    const nextReserved = reservedCount + 1;
    memoryScanQuotas.set(uid, { month, count, reservedCount: nextReserved });
    memoryReservations.set(`${uid}:${reservationId}`, {
      uid,
      month,
      status: 'reserved',
      createdAtMs: nowMs,
    });

    return {
      reservationId,
      used: count,
      reserved: nextReserved,
      limit,
      remaining: Math.max(0, limit - (count + nextReserved)),
      isPro,
      month,
    };
  }

  const quotaRef = db.collection(SCAN_QUOTAS_COLLECTION).doc(uid);
  const resRef = quotaRef.collection(RESERVATIONS_SUBCOLLECTION).doc(reservationId);

  const txResult = await db.runTransaction(async (tx) => {
    const [quotaSnap, resSnap] = await Promise.all([tx.get(quotaRef), tx.get(resRef)]);
    const data = quotaSnap.exists ? quotaSnap.data() : undefined;
    const count =
      data && data.month === month && typeof data.count === 'number' && data.count >= 0
        ? data.count
        : 0;
    const reservedCount =
      data &&
      data.month === month &&
      typeof data.reservedCount === 'number' &&
      data.reservedCount >= 0
        ? data.reservedCount
        : 0;

    if (resSnap.exists) {
      const existingData = resSnap.data();
      if (existingData?.status === 'reserved' || existingData?.status === 'committed') {
        return { count, reservedCount };
      }
    }

    if (count + reservedCount >= limit) {
      throw new ScanQuotaExceededError(count + reservedCount, limit, isPro, month);
    }

    const nextReserved = reservedCount + 1;
    tx.set(
      quotaRef,
      {
        userId: uid,
        month,
        count,
        reservedCount: nextReserved,
        updatedAt: new Date(nowMs),
      },
      { merge: true }
    );
    tx.set(resRef, {
      uid,
      month,
      status: 'reserved',
      createdAtMs: nowMs,
      expiresAtMs: nowMs + RESERVATION_TTL_MS,
    });

    return { count, reservedCount: nextReserved };
  });

  memoryScanQuotas.set(uid, {
    month,
    count: txResult.count,
    reservedCount: txResult.reservedCount,
  });

  return {
    reservationId,
    used: txResult.count,
    reserved: txResult.reservedCount,
    limit,
    remaining: Math.max(0, limit - (txResult.count + txResult.reservedCount)),
    isPro,
    month,
  };
}

/**
 * Idempotently commits a reserved scan quota slot after Gemini succeeds.
 */
export async function commitUserScanQuota(
  uid: string,
  reservationId: string
): Promise<{ used: number; reserved: number; month: string }> {
  const month = getServerMonthKey();
  const db = firebaseAdmin?.adminDb;

  if (!db) {
    const resKey = `${uid}:${reservationId}`;
    const existingRes = memoryReservations.get(resKey);
    const mem = memoryScanQuotas.get(uid);
    const count = mem && mem.month === month ? mem.count : 0;
    const reservedCount = mem && mem.month === month ? mem.reservedCount : 0;

    if (!existingRes || existingRes.status !== 'reserved') {
      return { used: count, reserved: reservedCount, month };
    }

    const nextCount = count + 1;
    const nextReserved = Math.max(0, reservedCount - 1);
    existingRes.status = 'committed';
    memoryScanQuotas.set(uid, { month, count: nextCount, reservedCount: nextReserved });
    return { used: nextCount, reserved: nextReserved, month };
  }

  const quotaRef = db.collection(SCAN_QUOTAS_COLLECTION).doc(uid);
  const resRef = quotaRef.collection(RESERVATIONS_SUBCOLLECTION).doc(reservationId);

  const txResult = await db.runTransaction(async (tx) => {
    const [quotaSnap, resSnap] = await Promise.all([tx.get(quotaRef), tx.get(resRef)]);
    const data = quotaSnap.exists ? quotaSnap.data() : undefined;
    const count =
      data && data.month === month && typeof data.count === 'number' && data.count >= 0
        ? data.count
        : 0;
    const reservedCount =
      data &&
      data.month === month &&
      typeof data.reservedCount === 'number' &&
      data.reservedCount >= 0
        ? data.reservedCount
        : 0;

    if (!resSnap.exists || resSnap.data()?.status !== 'reserved') {
      return { count, reservedCount };
    }

    const nextCount = count + 1;
    const nextReserved = Math.max(0, reservedCount - 1);

    tx.set(
      quotaRef,
      {
        userId: uid,
        month,
        count: nextCount,
        reservedCount: nextReserved,
        updatedAt: new Date(),
      },
      { merge: true }
    );
    tx.set(
      resRef,
      {
        status: 'committed',
        committedAtMs: Date.now(),
      },
      { merge: true }
    );

    return { count: nextCount, reservedCount: nextReserved };
  });

  memoryScanQuotas.set(uid, {
    month,
    count: txResult.count,
    reservedCount: txResult.reservedCount,
  });

  return { used: txResult.count, reserved: txResult.reservedCount, month };
}

/**
 * Idempotently releases a reserved scan quota slot after a Gemini error, timeout, or validation failure.
 */
export async function releaseUserScanQuota(
  uid: string,
  reservationId: string
): Promise<{ used: number; reserved: number; month: string }> {
  const month = getServerMonthKey();
  const db = firebaseAdmin?.adminDb;

  if (!db) {
    const resKey = `${uid}:${reservationId}`;
    const existingRes = memoryReservations.get(resKey);
    const mem = memoryScanQuotas.get(uid);
    const count = mem && mem.month === month ? mem.count : 0;
    const reservedCount = mem && mem.month === month ? mem.reservedCount : 0;

    if (!existingRes || existingRes.status !== 'reserved') {
      return { used: count, reserved: reservedCount, month };
    }

    const nextReserved = Math.max(0, reservedCount - 1);
    existingRes.status = 'released';
    memoryScanQuotas.set(uid, { month, count, reservedCount: nextReserved });
    return { used: count, reserved: nextReserved, month };
  }

  const quotaRef = db.collection(SCAN_QUOTAS_COLLECTION).doc(uid);
  const resRef = quotaRef.collection(RESERVATIONS_SUBCOLLECTION).doc(reservationId);

  const txResult = await db.runTransaction(async (tx) => {
    const [quotaSnap, resSnap] = await Promise.all([tx.get(quotaRef), tx.get(resRef)]);
    const data = quotaSnap.exists ? quotaSnap.data() : undefined;
    const count =
      data && data.month === month && typeof data.count === 'number' && data.count >= 0
        ? data.count
        : 0;
    const reservedCount =
      data &&
      data.month === month &&
      typeof data.reservedCount === 'number' &&
      data.reservedCount >= 0
        ? data.reservedCount
        : 0;

    if (!resSnap.exists || resSnap.data()?.status !== 'reserved') {
      return { count, reservedCount };
    }

    const nextReserved = Math.max(0, reservedCount - 1);
    tx.set(
      quotaRef,
      {
        userId: uid,
        month,
        count,
        reservedCount: nextReserved,
        updatedAt: new Date(),
      },
      { merge: true }
    );
    tx.set(
      resRef,
      {
        status: 'released',
        releasedAtMs: Date.now(),
      },
      { merge: true }
    );

    return { count, reservedCount: nextReserved };
  });

  memoryScanQuotas.set(uid, {
    month,
    count: txResult.count,
    reservedCount: txResult.reservedCount,
  });

  return { used: txResult.count, reserved: txResult.reservedCount, month };
}

/**
 * Convenience helper: atomically reserves and immediately commits 1 scan quota slot.
 */
export async function consumeUserScanQuota(uid: string): Promise<{
  used: number;
  limit: number;
  remaining: number;
  isPro: boolean;
  month: string;
}> {
  const reservation = await reserveUserScanQuota(uid);
  const committed = await commitUserScanQuota(uid, reservation.reservationId);
  return {
    used: committed.used,
    limit: reservation.limit,
    remaining: Math.max(0, reservation.limit - (committed.used + committed.reserved)),
    isPro: reservation.isPro,
    month: reservation.month,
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
