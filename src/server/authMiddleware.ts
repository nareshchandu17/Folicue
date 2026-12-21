import type express from 'express';
import { firebaseAdmin } from '../services/firebase-admin';
import { checkAuthenticatedAccountRateLimit, RateLimiterUnavailableError } from './rateLimiter';
import { logSecurityEvent } from './securityAudit';
import type { CommunityRole } from '../types/forum';

export const MAX_AUTH_HEADER_BYTES = 8192;
export const MAX_BEARER_TOKEN_LENGTH = 8192;
export const DEFAULT_RECENT_AUTH_WINDOW_MS = 5 * 60 * 1000; // 5 minutes

export interface AuthenticatedUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  role: CommunityRole;
}

declare global {
  namespace Express {
    interface Request {
      authToken?: string;
      tokenIatMs?: number;
      authTimeMs?: number;
      roleLookupFailed?: boolean;
    }
  }
}

function normalizeRole(raw: unknown): CommunityRole | null {
  if (raw === 'admin' || raw === 'moderator' || raw === 'member') {
    return raw;
  }
  return null;
}

export interface RoleResolutionResult {
  role: CommunityRole;
  lookupFailed: boolean;
}

/**
 * Resolves the authoritative role for an authenticated user and reports whether
 * the Firestore role lookup failed (so privileged operations can fail closed).
 * Uses server-managed `userRoles/{uid}` as the single source of truth; never grants
 * privileges from stale Firebase custom claims, legacy `admins` docs, or email addresses.
 */
export async function resolveAuthoritativeRoleWithStatus(
  uid: string,
  _email: string | undefined,
  _emailVerified: boolean,
  _claims: Record<string, unknown> = {}
): Promise<RoleResolutionResult> {
  const db = firebaseAdmin?.adminDb;
  if (!db) {
    return { role: 'member', lookupFailed: true };
  }

  try {
    const roleSnap = await db.collection('userRoles').doc(uid).get();
    if (!roleSnap.exists) {
      return { role: 'member', lookupFailed: false };
    }
    const roleData = roleSnap.data();
    if (roleData?.revoked === true) {
      return { role: 'member', lookupFailed: false };
    }
    const dbRole = normalizeRole(roleData?.role);
    return { role: dbRole ?? 'member', lookupFailed: false };
  } catch (err) {
    console.error('[authMiddleware] Role lookup failed in Firestore; failing closed for privileged roles:', {
      uid,
      error: err instanceof Error ? err.message : String(err),
    });
    return { role: 'member', lookupFailed: true };
  }
}

/**
 * Resolves the authoritative role for an authenticated user.
 * Backwards-compatible wrapper around `resolveAuthoritativeRoleWithStatus`.
 */
export async function resolveAuthoritativeRole(
  uid: string,
  email: string | undefined,
  emailVerified: boolean,
  claims: Record<string, unknown> = {}
): Promise<CommunityRole> {
  const result = await resolveAuthoritativeRoleWithStatus(uid, email, emailVerified, claims);
  return result.role;
}

/**
 * Express middleware that verifies Firebase ID tokens via Firebase Admin SDK.
 * Fails closed (503) whenever Admin Auth is unavailable in development or production.
 * Only permits explicit test-only mock bypass when NODE_ENV === 'test' AND
 * ALLOW_TEST_AUTH_BYPASS === 'true' with a `test_` prefixed token.
 */
export async function authenticateUser(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) {
  const authHeader = req.headers.authorization;
  if (!authHeader) {
    return res.status(401).json({ error: 'Authentication required. Missing or malformed Bearer token.' });
  }
  if (authHeader.length > MAX_AUTH_HEADER_BYTES) {
    return res.status(401).json({ error: 'Authentication token exceeds maximum allowed size.' });
  }
  if (!authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required. Missing or malformed Bearer token.' });
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return res.status(401).json({ error: 'Empty authentication token provided.' });
  }
  if (token.length > MAX_BEARER_TOKEN_LENGTH) {
    return res.status(401).json({ error: 'Authentication token exceeds maximum allowed size.' });
  }

  if (firebaseAdmin?.adminAuth) {
    try {
      const decoded = await firebaseAdmin.adminAuth.verifyIdToken(token);
      const email = decoded.email || '';
      const emailVerified = Boolean(decoded.email_verified);

      // Authoritative account deletion lock: block existing sessions once erasure begins.
      const requestPath =
        typeof req.originalUrl === 'string'
          ? req.originalUrl
          : typeof req.url === 'string'
            ? req.url
            : '';
      if (
        firebaseAdmin?.adminDb &&
        req.method !== 'GET' &&
        req.method !== 'HEAD' &&
        !requestPath.startsWith('/api/account/delete')
      ) {
        try {
          const lockSnap = await firebaseAdmin.adminDb
            .collection('accountDeletionLocks')
            .doc(decoded.uid)
            .get();
          if (lockSnap.exists && lockSnap.data()?.locked === true) {
            return res.status(403).json({
              error: 'This account is currently scheduled for deletion and cannot perform changes.',
              code: 'ACCOUNT_DELETION_LOCKED',
            });
          }
        } catch (lockErr) {
          console.error('[authMiddleware] Deletion lock lookup failed; failing closed for mutation:', {
            uid: decoded.uid,
            error: lockErr instanceof Error ? lockErr.message : String(lockErr),
          });
          return res.status(503).json({
            error: 'Account status check is temporarily unavailable. Please try again.',
            code: 'ACCOUNT_LOCK_CHECK_UNAVAILABLE',
          });
        }
      }

      const roleResolution = await resolveAuthoritativeRoleWithStatus(
        decoded.uid,
        email,
        emailVerified,
        decoded as Record<string, unknown>
      );

      req.authToken = token;
      req.tokenIatMs = typeof decoded.iat === 'number' ? decoded.iat * 1000 : undefined;
      req.authTimeMs = typeof decoded.auth_time === 'number' ? decoded.auth_time * 1000 : undefined;
      req.roleLookupFailed = roleResolution.lookupFailed;
      req.user = {
        uid: decoded.uid,
        email,
        emailVerified,
        role: roleResolution.role,
      };

      if (!(process.env.NODE_ENV === 'test' && process.env.DISABLE_RATE_LIMIT === 'true')) {
        try {
          const accountLimit = await checkAuthenticatedAccountRateLimit(decoded.uid);
          if (!accountLimit.allowed) {
            res.setHeader('Retry-After', String(accountLimit.retryAfterSec));
            return res.status(429).json({
              error: `Account rate limit exceeded. Please wait ${accountLimit.retryAfterSec}s before trying again.`,
            });
          }
        } catch (rateErr) {
          if (rateErr instanceof RateLimiterUnavailableError) {
            return res.status(503).json({
              error: rateErr.message,
              code: 'RATE_LIMITER_UNAVAILABLE',
            });
          }
          throw rateErr;
        }
      }

      return next();
    } catch (err: any) {
      logSecurityEvent({
        event: 'auth_token_rejected',
        severity: 'warn',
        requestId: req.requestId,
        ip: req.ip,
        method: req.method,
        path: req.originalUrl,
        statusCode: 401,
        detail: err?.code || 'invalid_or_expired_token',
      });
      return res.status(401).json({ error: 'Invalid or expired authentication session.' });
    }
  }

  // Dedicated test-only mock bypass (never enabled in development or production)
  if (
    process.env.NODE_ENV === 'test' &&
    process.env.ALLOW_TEST_AUTH_BYPASS === 'true' &&
    token.startsWith('test_') &&
    token.length > 5
  ) {
    const uid = token.slice(0, 64);
    req.user = {
      uid,
      email: 'test@folicue.ai',
      emailVerified: true,
      role: 'member',
    };
    return next();
  }

  // Fail closed when Firebase Admin Auth is unavailable
  return res.status(503).json({ error: 'Authentication service unavailable' });
}

export function requireVerifiedEmail(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  if (!req.user.emailVerified) {
    return res.status(403).json({ error: 'Email verification is required for this action.' });
  }
  return next();
}

/**
 * Enforces Firebase token revocation checking (`verifyIdToken(token, true)`)
 * on destructive or sensitive operations without adding overhead to low-risk reads.
 */
export async function requireRevocationCheck(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required.' });
  }

  if (firebaseAdmin?.adminAuth && req.authToken) {
    try {
      const decoded = await firebaseAdmin.adminAuth.verifyIdToken(req.authToken, true);
      if (typeof decoded.iat === 'number') {
        req.tokenIatMs = decoded.iat * 1000;
      }
      if (typeof decoded.auth_time === 'number') {
        req.authTimeMs = decoded.auth_time * 1000;
      }
    } catch {
      return res.status(401).json({ error: 'Session has been revoked or expired. Please sign in again.' });
    }
  }

  return next();
}

/**
 * Requires recent authentication (`auth_time` within `maxAgeMs`, default 5 minutes)
 * for irreversible or high-impact actions such as account deletion.
 */
export function requireRecentAuth(maxAgeMs = DEFAULT_RECENT_AUTH_WINDOW_MS) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (typeof req.authTimeMs !== 'number' || !Number.isFinite(req.authTimeMs)) {
      return res.status(401).json({
        error: 'Recent authentication is required for this action. Please re-authenticate and try again.',
        code: 'RECENT_AUTH_REQUIRED',
      });
    }
    const ageMs = Date.now() - req.authTimeMs;
    if (ageMs < -60_000 || ageMs > maxAgeMs) {
      return res.status(401).json({
        error: 'Your sign-in session is too old for this action. Please re-authenticate and try again.',
        code: 'RECENT_AUTH_REQUIRED',
      });
    }
    return next();
  };
}

export function requireRole(...allowedRoles: CommunityRole[]) {
  return async (req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }

    const isPrivilegedRoute = !allowedRoles.includes('member');
    if (isPrivilegedRoute) {
      if (req.roleLookupFailed) {
        return res.status(503).json({ error: 'Authorization service unavailable.' });
      }

      // 1. Check Firebase token revocation on privileged operations
      if (firebaseAdmin?.adminAuth && req.authToken) {
        try {
          const decoded = await firebaseAdmin.adminAuth.verifyIdToken(req.authToken, true);
          if (typeof decoded.iat === 'number') {
            req.tokenIatMs = decoded.iat * 1000;
          }
          if (typeof decoded.auth_time === 'number') {
            req.authTimeMs = decoded.auth_time * 1000;
          }
        } catch {
          return res.status(401).json({ error: 'Session has been revoked or expired. Please sign in again.' });
        }
      }

      // 2. Fail closed if server-side role store is unavailable for privileged operations
      const db = firebaseAdmin?.adminDb;
      if (!db) {
        return res.status(503).json({ error: 'Authorization service unavailable.' });
      }

      try {
        let liveRole: CommunityRole = 'member';
        const roleSnap = await db.collection('userRoles').doc(req.user.uid).get();
        if (roleSnap.exists) {
          const data = roleSnap.data();
          if (
            typeof data?.roleUpdatedAtMs === 'number' &&
            typeof req.tokenIatMs === 'number' &&
            req.tokenIatMs < data.roleUpdatedAtMs
          ) {
            return res.status(401).json({
              error: 'Your permissions were recently updated. Please sign in again with a fresh session.',
            });
          }
          liveRole = data?.revoked === true ? 'member' : (normalizeRole(data?.role) ?? 'member');
        }
        req.user.role = liveRole;
      } catch (err) {
        console.error('Failed to verify server-side role record:', err);
        return res.status(503).json({ error: 'Authorization service unavailable.' });
      }
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Insufficient permissions for this action.' });
    }
    return next();
  };
}

/**
 * Authoritative role-change workflow:
 * 1. Updates `userRoles/{uid}` with `roleUpdatedAtMs`
 * 2. Updates Firebase Auth custom claims
 * 3. Revokes refresh tokens so stale claims cannot persist
 * 4. Enforces fresh ID tokens on subsequent privileged calls
 * 5. Writes an immutable audit log entry in `roleAuditLogs`
 */
export async function setAuthoritativeUserRole(params: {
  targetUid: string;
  newRole: CommunityRole;
  changedBy: string;
  reason?: string;
  revoke?: boolean;
  email?: string | null;
}) {
  if (!firebaseAdmin?.adminDb || !firebaseAdmin?.adminAuth) {
    throw new Error('Firebase Admin SDK (Auth + Firestore) is required to update roles.');
  }

  const db = firebaseAdmin.adminDb;
  const auth = firebaseAdmin.adminAuth;
  const revoke = Boolean(params.revoke);
  const targetRole: CommunityRole = revoke ? 'member' : params.newRole;
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  const roleRef = db.collection('userRoles').doc(params.targetUid);
  const existingSnap = await roleRef.get();
  const previousRole = existingSnap.exists
    ? (normalizeRole(existingSnap.data()?.role) ?? 'member')
    : 'member';

  // 1. Update authoritative role record
  await roleRef.set(
    {
      uid: params.targetUid,
      ...(params.email !== undefined ? { email: params.email } : {}),
      role: targetRole,
      revoked: revoke,
      roleUpdatedAtMs: nowMs,
      changedBy: params.changedBy,
      changedAt: nowIso,
      ...(revoke ? { revokedAt: nowIso } : { provisionedAt: nowIso }),
      updatedAt: new Date(nowMs),
    },
    { merge: true }
  );

  // 2. Update Firebase Auth custom claims
  await auth.setCustomUserClaims(params.targetUid, {
    role: targetRole,
    admin: targetRole === 'admin',
    moderator: targetRole === 'moderator' || targetRole === 'admin',
  });

  // 3. Revoke refresh tokens so existing sessions must re-authenticate
  await auth.revokeRefreshTokens(params.targetUid);

  // 5. Audit who performed the change and when
  await db.collection('roleAuditLogs').add({
    actorUid: params.changedBy,
    targetUid: params.targetUid,
    previousRole,
    newRole: targetRole,
    timestamp: nowIso,
    revoked: revoke,
    changedBy: params.changedBy,
    changedAt: nowIso,
    reason: params.reason || (revoke ? 'role_revoked' : 'role_updated'),
  });

  logSecurityEvent({
    event: 'role_changed',
    severity: 'info',
    uid: params.changedBy,
    detail: `target=${params.targetUid} ${previousRole}->${targetRole} revoked=${revoke}`,
  });

  return {
    uid: params.targetUid,
    previousRole,
    newRole: targetRole,
    revoked: revoke,
    roleUpdatedAtMs: nowMs,
    changedAt: nowIso,
  };
}
