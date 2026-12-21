import crypto from 'node:crypto';
import { firebaseAdmin } from '../services/firebase-admin';
import { getAuthoritativeSubscription } from './paymentService';

export const SERVER_FREE_MONTHLY_SCANS = 5;
export const SERVER_PRO_MONTHLY_SCANS = 30;
const SCAN_QUOTAS_COLLECTION = 'scanQuotas';
const RESERVATIONS_SUBCOLLECTION = 'reservations';
export const RESERVATION_TTL_MS = 5 * 60 * 1000; // 5 minutes

export type ScanOperation = 'analyze' | 'diagnose';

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

export class ScanQuotaUnavailableError extends Error {
  statusCode = 503;
  code = 'QUOTA_SERVICE_UNAVAILABLE';

  constructor(message = 'Quota enforcement service is temporarily unavailable. Please try again shortly.') {
    super(message);
    this.name = 'ScanQuotaUnavailableError';
  }
}

export class ScanReservationConflictError extends Error {
  statusCode = 409;

  constructor(
    message: string,
    public code:
      | 'IDEMPOTENCY_OPERATION_MISMATCH'
      | 'IDEMPOTENCY_KEY_ALREADY_USED'
      | 'RESERVATION_IN_PROGRESS'
      | 'RESERVATION_EXPIRED'
      | 'RESERVATION_LEASE_LOST'
      | 'RESERVATION_NOT_ACTIVE'
  ) {
    super(message);
    this.name = 'ScanReservationConflictError';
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
  operation: ScanOperation;
  leaseToken: string;
  status: 'reserved' | 'committed' | 'released' | 'expired';
  createdAtMs: number;
  expiresAtMs: number;
  cachedResult?: unknown;
}

// Test-only in-memory stores (NEVER used in production or on Firestore errors).
const memoryScanQuotas = new Map<string, QuotaRecord>();
const memoryReservations = new Map<string, MemoryReservation>();
const memoryAiFeatureQuotas = new Map<string, { month: string; count: number }>();

export function getServerMonthKey(date = new Date()): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function clearServerScanQuotas(): void {
  memoryScanQuotas.clear();
  memoryReservations.clear();
  memoryAiFeatureQuotas.clear();
}

function getQuotaDbOrFail() {
  const db = firebaseAdmin?.adminDb;
  if (db) return db;
  if (process.env.NODE_ENV === 'test') {
    return null;
  }
  throw new ScanQuotaUnavailableError();
}

async function readAuthoritativeUsage(
  uid: string,
  month: string
): Promise<{ count: number; reservedCount: number }> {
  const db = getQuotaDbOrFail();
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
    return { count, reservedCount };
  } catch (err) {
    console.error('[scanQuotaService] Failed to read quota from Firestore; failing closed:', {
      uid,
      error: err instanceof Error ? err.message : String(err),
    });
    throw new ScanQuotaUnavailableError();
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
  leaseToken: string;
  operation: ScanOperation;
  status: 'reserved' | 'committed';
  shouldExecute: boolean;
  isReplay: boolean;
  inProgress: boolean;
  cachedResult?: unknown;
  used: number;
  reserved: number;
  limit: number;
  remaining: number;
  isPro: boolean;
  month: string;
}

/**
 * Atomically reserves 1 scan quota slot BEFORE calling Gemini.
 * - Binds idempotency keys to `(uid, operation)`.
 * - Never authorizes a duplicate Gemini call for a `committed` or active `reserved` key.
 * - Safely recovers expired reservations with a fresh `leaseToken`.
 * - Fails closed (503) in production or on Firestore errors; never falls back to memory.
 */
export async function reserveUserScanQuota(
  uid: string,
  providedReservationId?: string,
  options?: { operation?: ScanOperation; nowMs?: number }
): Promise<ScanReservationResult> {
  const nowMs = options?.nowMs ?? Date.now();
  const month = getServerMonthKey(new Date(nowMs));
  const operation: ScanOperation = options?.operation ?? 'analyze';
  const subscription = await getAuthoritativeSubscription(uid);
  const isPro = Boolean(subscription?.isPro);
  const limit = isPro ? SERVER_PRO_MONTHLY_SCANS : SERVER_FREE_MONTHLY_SCANS;
  const reservationId =
    providedReservationId && /^[a-zA-Z0-9_-]{8,128}$/.test(providedReservationId)
      ? providedReservationId
      : crypto.randomUUID();
  const newLeaseToken = crypto.randomUUID();

  const db = getQuotaDbOrFail();
  if (!db) {
    // Test-only in-memory path when firebaseAdmin.adminDb is absent in NODE_ENV=test
    const resKey = `${uid}:${reservationId}`;
    const existingRes = memoryReservations.get(resKey);
    const mem = memoryScanQuotas.get(uid);
    const count = mem && mem.month === month ? mem.count : 0;
    const reservedCount = mem && mem.month === month ? mem.reservedCount : 0;

    if (existingRes) {
      if (existingRes.operation !== operation) {
        throw new ScanReservationConflictError(
          'Idempotency key cannot be reused across different scan operations.',
          'IDEMPOTENCY_OPERATION_MISMATCH'
        );
      }
      if (existingRes.status === 'committed') {
        return {
          reservationId,
          leaseToken: existingRes.leaseToken,
          operation,
          status: 'committed',
          shouldExecute: false,
          isReplay: true,
          inProgress: false,
          cachedResult: existingRes.cachedResult,
          used: count,
          reserved: reservedCount,
          limit,
          remaining: Math.max(0, limit - (count + reservedCount)),
          isPro,
          month,
        };
      }
      if (existingRes.status === 'reserved' && existingRes.expiresAtMs > nowMs) {
        return {
          reservationId,
          leaseToken: existingRes.leaseToken,
          operation,
          status: 'reserved',
          shouldExecute: false,
          isReplay: false,
          inProgress: true,
          used: count,
          reserved: reservedCount,
          limit,
          remaining: Math.max(0, limit - (count + reservedCount)),
          isPro,
          month,
        };
      }
      if (existingRes.status === 'reserved' && existingRes.expiresAtMs <= nowMs) {
        // Reclaim expired reservation atomically without inflating reservedCount
        existingRes.leaseToken = newLeaseToken;
        existingRes.expiresAtMs = nowMs + RESERVATION_TTL_MS;
        existingRes.month = month;
        const nextReserved = existingRes.month === month ? reservedCount : 1;
        memoryScanQuotas.set(uid, { month, count, reservedCount: Math.max(1, nextReserved) });
        return {
          reservationId,
          leaseToken: newLeaseToken,
          operation,
          status: 'reserved',
          shouldExecute: true,
          isReplay: false,
          inProgress: false,
          used: count,
          reserved: Math.max(1, nextReserved),
          limit,
          remaining: Math.max(0, limit - (count + Math.max(1, nextReserved))),
          isPro,
          month,
        };
      }
    }

    if (count + reservedCount >= limit) {
      throw new ScanQuotaExceededError(count + reservedCount, limit, isPro, month);
    }

    const nextReserved = reservedCount + 1;
    memoryScanQuotas.set(uid, { month, count, reservedCount: nextReserved });
    memoryReservations.set(resKey, {
      uid,
      month,
      operation,
      leaseToken: newLeaseToken,
      status: 'reserved',
      createdAtMs: nowMs,
      expiresAtMs: nowMs + RESERVATION_TTL_MS,
    });

    return {
      reservationId,
      leaseToken: newLeaseToken,
      operation,
      status: 'reserved',
      shouldExecute: true,
      isReplay: false,
      inProgress: false,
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

  try {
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
        const existingData = resSnap.data() || {};
        if (existingData.operation && existingData.operation !== operation) {
          throw new ScanReservationConflictError(
            'Idempotency key cannot be reused across different scan operations.',
            'IDEMPOTENCY_OPERATION_MISMATCH'
          );
        }

        if (existingData.status === 'committed') {
          return {
            count,
            reservedCount,
            leaseToken: String(existingData.leaseToken || ''),
            status: 'committed' as const,
            shouldExecute: false,
            isReplay: true,
            inProgress: false,
            cachedResult: existingData.cachedResult,
          };
        }

        if (existingData.status === 'reserved') {
          const expiresAtMs = Number(existingData.expiresAtMs || 0);
          if (expiresAtMs > nowMs) {
            return {
              count,
              reservedCount,
              leaseToken: String(existingData.leaseToken || ''),
              status: 'reserved' as const,
              shouldExecute: false,
              isReplay: false,
              inProgress: true,
            };
          }

          // Expired reservation recovery: reclaim slot without double-counting reservedCount.
          const sameMonth = existingData.month === month;
          const nextReserved = sameMonth ? Math.max(1, reservedCount) : reservedCount + 1;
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
            operation,
            leaseToken: newLeaseToken,
            status: 'reserved',
            createdAtMs: existingData.createdAtMs || nowMs,
            reclaimedAtMs: nowMs,
            expiresAtMs: nowMs + RESERVATION_TTL_MS,
          });
          return {
            count,
            reservedCount: nextReserved,
            leaseToken: newLeaseToken,
            status: 'reserved' as const,
            shouldExecute: true,
            isReplay: false,
            inProgress: false,
          };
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
        operation,
        leaseToken: newLeaseToken,
        status: 'reserved',
        createdAtMs: nowMs,
        expiresAtMs: nowMs + RESERVATION_TTL_MS,
      });

      return {
        count,
        reservedCount: nextReserved,
        leaseToken: newLeaseToken,
        status: 'reserved' as const,
        shouldExecute: true,
        isReplay: false,
        inProgress: false,
      };
    });

    return {
      reservationId,
      leaseToken: txResult.leaseToken,
      operation,
      status: txResult.status,
      shouldExecute: txResult.shouldExecute,
      isReplay: txResult.isReplay,
      inProgress: txResult.inProgress,
      cachedResult: txResult.cachedResult,
      used: txResult.count,
      reserved: txResult.reservedCount,
      limit,
      remaining: Math.max(0, limit - (txResult.count + txResult.reservedCount)),
      isPro,
      month,
    };
  } catch (err) {
    if (err instanceof ScanQuotaExceededError || err instanceof ScanReservationConflictError) {
      throw err;
    }
    console.error('[scanQuotaService] Reservation transaction failed; failing closed:', {
      uid,
      operation,
      error: err instanceof Error ? err.message : String(err),
    });
    throw new ScanQuotaUnavailableError();
  }
}

/**
 * Idempotently commits a reserved scan quota slot after Gemini succeeds.
 * Prevents late commits if the reservation expired or its lease was reclaimed.
 */
export async function commitUserScanQuota(
  uid: string,
  reservationId: string,
  options?: { leaseToken?: string; result?: unknown; nowMs?: number }
): Promise<{ used: number; reserved: number; month: string }> {
  const nowMs = options?.nowMs ?? Date.now();
  const fallbackMonth = getServerMonthKey(new Date(nowMs));
  const db = getQuotaDbOrFail();

  if (!db) {
    const resKey = `${uid}:${reservationId}`;
    const existingRes = memoryReservations.get(resKey);
    const month = existingRes?.month || fallbackMonth;
    const mem = memoryScanQuotas.get(uid);
    const count = mem && mem.month === month ? mem.count : 0;
    const reservedCount = mem && mem.month === month ? mem.reservedCount : 0;

    if (!existingRes) {
      return { used: count, reserved: reservedCount, month };
    }
    if (existingRes.status === 'committed') {
      return { used: count, reserved: reservedCount, month };
    }
    if (existingRes.status !== 'reserved') {
      throw new ScanReservationConflictError(
        'Reservation is no longer active and cannot be committed.',
        'RESERVATION_NOT_ACTIVE'
      );
    }
    if (options?.leaseToken && existingRes.leaseToken !== options.leaseToken) {
      throw new ScanReservationConflictError(
        'Reservation lease has been reclaimed by a newer request.',
        'RESERVATION_LEASE_LOST'
      );
    }
    if (nowMs > existingRes.expiresAtMs) {
      existingRes.status = 'expired';
      const nextReserved = Math.max(0, reservedCount - 1);
      memoryScanQuotas.set(uid, { month, count, reservedCount: nextReserved });
      throw new ScanReservationConflictError(
        'Reservation expired before completion.',
        'RESERVATION_EXPIRED'
      );
    }

    const nextCount = count + 1;
    const nextReserved = Math.max(0, reservedCount - 1);
    existingRes.status = 'committed';
    if (options?.result !== undefined) {
      existingRes.cachedResult = options.result;
    }
    memoryScanQuotas.set(uid, { month, count: nextCount, reservedCount: nextReserved });
    return { used: nextCount, reserved: nextReserved, month };
  }

  const quotaRef = db.collection(SCAN_QUOTAS_COLLECTION).doc(uid);
  const resRef = quotaRef.collection(RESERVATIONS_SUBCOLLECTION).doc(reservationId);

  try {
    return await db.runTransaction(async (tx) => {
      const [quotaSnap, resSnap] = await Promise.all([tx.get(quotaRef), tx.get(resRef)]);
      const data = quotaSnap.exists ? quotaSnap.data() : undefined;
      const resData = resSnap.exists ? resSnap.data() : undefined;
      const month = typeof resData?.month === 'string' ? resData.month : fallbackMonth;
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

      if (!resData) {
        return { used: count, reserved: reservedCount, month };
      }
      if (resData.status === 'committed') {
        return { used: count, reserved: reservedCount, month };
      }
      if (resData.status !== 'reserved') {
        throw new ScanReservationConflictError(
          'Reservation is no longer active and cannot be committed.',
          'RESERVATION_NOT_ACTIVE'
        );
      }
      if (options?.leaseToken && resData.leaseToken && resData.leaseToken !== options.leaseToken) {
        throw new ScanReservationConflictError(
          'Reservation lease has been reclaimed by a newer request.',
          'RESERVATION_LEASE_LOST'
        );
      }
      if (typeof resData.expiresAtMs === 'number' && nowMs > resData.expiresAtMs) {
        const nextReserved = Math.max(0, reservedCount - 1);
        tx.set(
          quotaRef,
          { userId: uid, month, count, reservedCount: nextReserved, updatedAt: new Date(nowMs) },
          { merge: true }
        );
        tx.set(
          resRef,
          { status: 'expired', expiredAtMs: nowMs },
          { merge: true }
        );
        throw new ScanReservationConflictError(
          'Reservation expired before completion.',
          'RESERVATION_EXPIRED'
        );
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
          updatedAt: new Date(nowMs),
        },
        { merge: true }
      );
      tx.set(
        resRef,
        {
          status: 'committed',
          committedAtMs: nowMs,
          ...(options?.result !== undefined ? { cachedResult: options.result } : {}),
        },
        { merge: true }
      );

      return { used: nextCount, reserved: nextReserved, month };
    });
  } catch (err) {
    if (err instanceof ScanReservationConflictError) {
      throw err;
    }
    console.error('[scanQuotaService] Commit transaction failed; failing closed:', {
      uid,
      error: err instanceof Error ? err.message : String(err),
    });
    throw new ScanQuotaUnavailableError();
  }
}

/**
 * Idempotently releases a reserved scan quota slot after a Gemini error, timeout, or validation failure.
 * Never releases a committed reservation or another request's reclaimed lease.
 */
export async function releaseUserScanQuota(
  uid: string,
  reservationId: string,
  options?: { leaseToken?: string; nowMs?: number }
): Promise<{ used: number; reserved: number; month: string }> {
  const nowMs = options?.nowMs ?? Date.now();
  const fallbackMonth = getServerMonthKey(new Date(nowMs));
  const db = getQuotaDbOrFail();

  if (!db) {
    const resKey = `${uid}:${reservationId}`;
    const existingRes = memoryReservations.get(resKey);
    const month = existingRes?.month || fallbackMonth;
    const mem = memoryScanQuotas.get(uid);
    const count = mem && mem.month === month ? mem.count : 0;
    const reservedCount = mem && mem.month === month ? mem.reservedCount : 0;

    if (!existingRes || existingRes.status !== 'reserved') {
      return { used: count, reserved: reservedCount, month };
    }
    if (options?.leaseToken && existingRes.leaseToken !== options.leaseToken) {
      return { used: count, reserved: reservedCount, month };
    }

    const nextReserved = Math.max(0, reservedCount - 1);
    existingRes.status = 'released';
    memoryScanQuotas.set(uid, { month, count, reservedCount: nextReserved });
    return { used: count, reserved: nextReserved, month };
  }

  const quotaRef = db.collection(SCAN_QUOTAS_COLLECTION).doc(uid);
  const resRef = quotaRef.collection(RESERVATIONS_SUBCOLLECTION).doc(reservationId);

  try {
    return await db.runTransaction(async (tx) => {
      const [quotaSnap, resSnap] = await Promise.all([tx.get(quotaRef), tx.get(resRef)]);
      const data = quotaSnap.exists ? quotaSnap.data() : undefined;
      const resData = resSnap.exists ? resSnap.data() : undefined;
      const month = typeof resData?.month === 'string' ? resData.month : fallbackMonth;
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

      if (!resData || resData.status !== 'reserved') {
        return { used: count, reserved: reservedCount, month };
      }
      if (options?.leaseToken && resData.leaseToken && resData.leaseToken !== options.leaseToken) {
        return { used: count, reserved: reservedCount, month };
      }

      const nextReserved = Math.max(0, reservedCount - 1);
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
      tx.set(
        resRef,
        {
          status: 'released',
          releasedAtMs: nowMs,
        },
        { merge: true }
      );

      return { used: count, reserved: nextReserved, month };
    });
  } catch (err) {
    console.error('[scanQuotaService] Release transaction failed:', {
      uid,
      error: err instanceof Error ? err.message : String(err),
    });
    throw new ScanQuotaUnavailableError();
  }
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
  const committed = await commitUserScanQuota(uid, reservation.reservationId, {
    leaseToken: reservation.leaseToken,
  });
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

  const db = getQuotaDbOrFail();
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
  try {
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

    return {
      feature,
      used: nextCount,
      limit,
      remaining: Math.max(0, limit - nextCount),
      isPro,
      month,
    };
  } catch (err) {
    if (err instanceof AiQuotaExceededError) {
      throw err;
    }
    console.error('[scanQuotaService] AI feature quota transaction failed; failing closed:', {
      uid,
      feature,
      error: err instanceof Error ? err.message : String(err),
    });
    throw new ScanQuotaUnavailableError();
  }
}
