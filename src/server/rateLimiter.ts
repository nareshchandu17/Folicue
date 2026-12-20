import crypto from 'node:crypto';
import type express from 'express';
import { firebaseAdmin } from '../services/firebase-admin';

export type RateLimitKeyType = 'ip' | 'user' | 'auto';
export type RateLimitBackend = 'redis' | 'firestore' | 'memory';

export interface RateLimitOptions {
  scope: string;
  maxRequests: number;
  windowMs: number;
  keyType?: RateLimitKeyType;
  skip?: (req: express.Request) => boolean;
}

export interface RateLimitResult {
  allowed: boolean;
  count: number;
  limit: number;
  remaining: number;
  resetAtMs: number;
  retryAfterSec: number;
  backend: RateLimitBackend;
}

interface FixedWindowEntry {
  count: number;
  resetAtMs: number;
}

// Bounded O(1)-per-key in-memory fallback (never stores unbounded timestamp arrays)
export const MAX_MEMORY_BUCKETS = 10_000;
const memoryBuckets = new Map<string, FixedWindowEntry>();

export function clearRateLimitBuckets() {
  memoryBuckets.clear();
}

function getRedisRestConfig(): { url: string; token: string } | null {
  const url =
    process.env.UPSTASH_REDIS_REST_URL?.trim() ||
    process.env.REDIS_REST_URL?.trim();
  const token =
    process.env.UPSTASH_REDIS_REST_TOKEN?.trim() ||
    process.env.REDIS_REST_TOKEN?.trim();
  if (!url || !token) return null;
  return { url: url.replace(/\/+$/, ''), token };
}

function normalizeClientIp(req: express.Request): string {
  const raw = req.ip || req.socket?.remoteAddress || 'unknown';
  return raw.replace(/^::ffff:/, '').trim() || 'unknown';
}

function resolveIdentifier(req: express.Request, keyType: RateLimitKeyType): string {
  if (keyType === 'ip') {
    return `ip:${normalizeClientIp(req)}`;
  }
  if (keyType === 'user') {
    return req.user?.uid ? `user:${req.user.uid}` : `ip:${normalizeClientIp(req)}`;
  }
  return req.user?.uid ? `user:${req.user.uid}` : `ip:${normalizeClientIp(req)}`;
}

function hashBucketKey(scope: string, identifier: string): string {
  return crypto.createHash('sha256').update(`${scope}:${identifier}`).digest('hex');
}

function pruneMemoryBuckets(now: number) {
  if (memoryBuckets.size < MAX_MEMORY_BUCKETS) return;
  for (const [k, v] of memoryBuckets) {
    if (v.resetAtMs <= now) {
      memoryBuckets.delete(k);
    }
    if (memoryBuckets.size < MAX_MEMORY_BUCKETS * 0.85) {
      break;
    }
  }
  while (memoryBuckets.size >= MAX_MEMORY_BUCKETS) {
    const oldestKey = memoryBuckets.keys().next().value;
    if (!oldestKey) break;
    memoryBuckets.delete(oldestKey);
  }
}

function consumeMemoryRateLimit(
  hashedKey: string,
  maxRequests: number,
  windowMs: number,
  now = Date.now()
): RateLimitResult {
  let entry = memoryBuckets.get(hashedKey);
  if (!entry || entry.resetAtMs <= now) {
    pruneMemoryBuckets(now);
    entry = { count: 0, resetAtMs: now + windowMs };
    memoryBuckets.set(hashedKey, entry);
  } else {
    // Refresh insertion order for LRU eviction
    memoryBuckets.delete(hashedKey);
    memoryBuckets.set(hashedKey, entry);
  }

  entry.count += 1;
  const allowed = entry.count <= maxRequests;
  const remaining = Math.max(0, maxRequests - entry.count);
  const retryAfterSec = Math.max(1, Math.ceil((entry.resetAtMs - now) / 1000));

  return {
    allowed,
    count: entry.count,
    limit: maxRequests,
    remaining,
    resetAtMs: entry.resetAtMs,
    retryAfterSec,
    backend: 'memory',
  };
}

async function consumeRedisRestRateLimit(
  config: { url: string; token: string },
  redisKey: string,
  maxRequests: number,
  windowMs: number,
  now = Date.now()
): Promise<RateLimitResult> {
  const response = await fetch(`${config.url}/pipeline`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify([
      ['INCR', redisKey],
      ['PTTL', redisKey],
    ]),
  });

  if (!response.ok) {
    throw new Error(`Redis REST pipeline failed with status ${response.status}`);
  }

  const results = (await response.json()) as Array<{ result?: number; error?: string }>;
  const count = Number(results?.[0]?.result ?? 1);
  let pttl = Number(results?.[1]?.result ?? -1);

  if (pttl < 0) {
    await fetch(`${config.url}/pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify([['PEXPIRE', redisKey, windowMs]]),
    }).catch(() => {});
    pttl = windowMs;
  }

  const resetAtMs = now + Math.max(1, pttl);
  const allowed = count <= maxRequests;
  const remaining = Math.max(0, maxRequests - count);
  const retryAfterSec = Math.max(1, Math.ceil(pttl / 1000));

  return {
    allowed,
    count,
    limit: maxRequests,
    remaining,
    resetAtMs,
    retryAfterSec,
    backend: 'redis',
  };
}

async function consumeFirestoreRateLimit(
  db: FirebaseFirestore.Firestore,
  hashedKey: string,
  scope: string,
  maxRequests: number,
  windowMs: number,
  now = Date.now()
): Promise<RateLimitResult> {
  const docRef = db.collection('rateLimits').doc(hashedKey);

  const txResult = await db.runTransaction(async (tx) => {
    const snap = await tx.get(docRef);
    const data = snap.exists ? snap.data() : undefined;

    const existingResetAt = typeof data?.resetAtMs === 'number' ? data.resetAtMs : 0;
    const isExpired = !snap.exists || existingResetAt <= now;

    const nextCount = isExpired ? 1 : (typeof data?.count === 'number' ? data.count : 0) + 1;
    const nextResetAt = isExpired ? now + windowMs : existingResetAt;

    tx.set(
      docRef,
      {
        scope,
        count: nextCount,
        resetAtMs: nextResetAt,
        updatedAtMs: now,
        expiresAt: new Date(nextResetAt + 60_000),
      },
      { merge: true }
    );

    return { count: nextCount, resetAtMs: nextResetAt };
  });

  const allowed = txResult.count <= maxRequests;
  const remaining = Math.max(0, maxRequests - txResult.count);
  const retryAfterSec = Math.max(1, Math.ceil((txResult.resetAtMs - now) / 1000));

  return {
    allowed,
    count: txResult.count,
    limit: maxRequests,
    remaining,
    resetAtMs: txResult.resetAtMs,
    retryAfterSec,
    backend: 'firestore',
  };
}

/**
 * Shared/distributed fixed-window rate limit check.
 * Priority:
 * 1. Redis REST (`UPSTASH_REDIS_REST_URL` / `REDIS_REST_URL`)
 * 2. Firestore atomic transaction (`rateLimits/{hash}`) in production or emulator
 * 3. Bounded LRU in-memory fallback (`MAX_MEMORY_BUCKETS`)
 */
export async function consumeRateLimit(params: {
  scope: string;
  identifier: string;
  maxRequests: number;
  windowMs: number;
  now?: number;
}): Promise<RateLimitResult> {
  const { scope, identifier, maxRequests, windowMs } = params;
  const now = params.now ?? Date.now();
  const hashedKey = hashBucketKey(scope, identifier);

  const redisConfig = getRedisRestConfig();
  if (redisConfig) {
    try {
      return await consumeRedisRestRateLimit(
        redisConfig,
        `folicue:rl:${scope}:${hashedKey}`,
        maxRequests,
        windowMs,
        now
      );
    } catch (err) {
      console.warn('[rateLimiter] Redis REST error, falling back:', err instanceof Error ? err.message : err);
    }
  }

  const canUseFirestore =
    Boolean(firebaseAdmin?.adminDb) &&
    (process.env.NODE_ENV !== 'test' || Boolean(process.env.FIRESTORE_EMULATOR_HOST));

  if (canUseFirestore && firebaseAdmin?.adminDb) {
    try {
      return await consumeFirestoreRateLimit(
        firebaseAdmin.adminDb,
        hashedKey,
        scope,
        maxRequests,
        windowMs,
        now
      );
    } catch (err) {
      console.warn('[rateLimiter] Firestore transaction error, falling back:', err instanceof Error ? err.message : err);
    }
  }

  return consumeMemoryRateLimit(hashedKey, maxRequests, windowMs, now);
}

/**
 * Express middleware enforcing distributed rate limiting per IP or authenticated user.
 * Disabled only when NODE_ENV === 'test' AND DISABLE_RATE_LIMIT === 'true'.
 */
export function rateLimitMutation(options: RateLimitOptions) {
  const keyType: RateLimitKeyType = options.keyType ?? 'auto';

  return async (req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (process.env.NODE_ENV === 'test' && process.env.DISABLE_RATE_LIMIT === 'true') {
      return next();
    }
    if (options.skip && options.skip(req)) {
      return next();
    }

    const identifier = resolveIdentifier(req, keyType);
    const result = await consumeRateLimit({
      scope: options.scope,
      identifier,
      maxRequests: options.maxRequests,
      windowMs: options.windowMs,
    });

    res.setHeader('X-RateLimit-Limit', String(result.limit));
    res.setHeader('X-RateLimit-Remaining', String(result.remaining));
    res.setHeader('X-RateLimit-Reset', String(Math.ceil(result.resetAtMs / 1000)));

    if (!result.allowed) {
      res.setHeader('Retry-After', String(result.retryAfterSec));
      return res.status(429).json({
        error: `Too many requests. Please wait ${result.retryAfterSec}s before trying again.`,
      });
    }

    return next();
  };
}

/**
 * Global account-based rate limit for authenticated API requests (separate from anonymous IP limits).
 */
export async function checkAuthenticatedAccountRateLimit(
  uid: string,
  maxRequests = Number(process.env.AUTH_GLOBAL_RATE_LIMIT_PER_MIN || 240),
  windowMs = 60_000
): Promise<RateLimitResult> {
  return consumeRateLimit({
    scope: 'global-auth-account',
    identifier: `user:${uid}`,
    maxRequests,
    windowMs,
  });
}
