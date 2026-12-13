import type express from 'express';
import { firebaseAdmin } from '../services/firebase-admin';
import type { CommunityRole } from '../types/forum';

export interface AuthenticatedUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  role: CommunityRole;
}

const DEFAULT_PRIMARY_ADMIN_EMAIL = 'nareshchandu27@gmail.com';

export function getPrimaryAdminEmail(): string {
  return (process.env.PRIMARY_ADMIN_EMAIL || DEFAULT_PRIMARY_ADMIN_EMAIL).toLowerCase().trim();
}

function normalizeRole(raw: unknown): CommunityRole | null {
  if (raw === 'admin' || raw === 'moderator' || raw === 'member') {
    return raw;
  }
  return null;
}

/**
 * Resolves the authoritative role for an authenticated user.
 * Priority:
 * 1. Explicit verified primary owner/admin email
 * 2. Firebase Auth custom claims (`role`, `admin`, `moderator`)
 * 3. Server-administered Firestore `userRoles/{uid}` or legacy `admins/{uid}` record
 * 4. Default `'member'`
 */
export async function resolveAuthoritativeRole(
  uid: string,
  email: string | undefined,
  emailVerified: boolean,
  claims: Record<string, unknown> = {}
): Promise<CommunityRole> {
  const normalizedEmail = (email || '').toLowerCase().trim();
  if (emailVerified && normalizedEmail && normalizedEmail === getPrimaryAdminEmail()) {
    return 'admin';
  }

  const claimRole = normalizeRole(claims.role);
  if (claimRole === 'admin') return 'admin';
  if (claims.admin === true) return 'admin';
  if (claimRole === 'moderator' || claims.moderator === true) return 'moderator';

  const db = firebaseAdmin?.adminDb;
  if (db) {
    try {
      const roleSnap = await db.collection('userRoles').doc(uid).get();
      if (roleSnap.exists) {
        const dbRole = normalizeRole(roleSnap.data()?.role);
        if (dbRole) return dbRole;
      }

      const legacyAdminSnap = await db.collection('admins').doc(uid).get();
      if (legacyAdminSnap.exists) {
        return 'admin';
      }
    } catch (err) {
      console.warn('Role lookup warning for uid', uid, err);
    }
  }

  return 'member';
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
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required. Missing or malformed Bearer token.' });
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return res.status(401).json({ error: 'Empty authentication token provided.' });
  }

  if (firebaseAdmin?.adminAuth) {
    try {
      const decoded = await firebaseAdmin.adminAuth.verifyIdToken(token);
      const email = decoded.email || '';
      const emailVerified = Boolean(decoded.email_verified);
      const role = await resolveAuthoritativeRole(
        decoded.uid,
        email,
        emailVerified,
        decoded as Record<string, unknown>
      );

      req.user = {
        uid: decoded.uid,
        email,
        emailVerified,
        role,
      };
      return next();
    } catch (err: any) {
      if (process.env.NODE_ENV !== 'test') {
        console.warn('[authMiddleware] verifyIdToken failed:', err?.code || err?.message || err);
      }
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

export function requireRole(...allowedRoles: CommunityRole[]) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Insufficient permissions for this action.' });
    }
    return next();
  };
}
