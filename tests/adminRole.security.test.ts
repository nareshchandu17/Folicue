import { describe, it, expect, beforeEach, vi } from 'vitest';
import fs from 'fs';
import path from 'path';

const mockRoleDb = vi.hoisted(() => {
  const store = new Map<string, Map<string, Record<string, any>>>();
  const auditLogs: Array<Record<string, any>> = [];
  const revokedRefreshUsers: string[] = [];
  const customClaimsCalls: Array<{ uid: string; claims: Record<string, any> }> = [];
  let dbEnabled = true;
  let verifyRevoked = false;

  const getCol = (name: string) => {
    if (!store.has(name)) store.set(name, new Map());
    return store.get(name)!;
  };
  const adminDb = {
    collection: (colName: string) => ({
      doc: (docId: string) => ({
        get: async () => {
          const data = getCol(colName).get(docId);
          return { exists: Boolean(data), data: () => (data ? { ...data } : undefined) };
        },
        set: async (data: Record<string, any>, opts?: { merge?: boolean }) => {
          const col = getCol(colName);
          const prev = opts?.merge ? col.get(docId) || {} : {};
          col.set(docId, { ...prev, ...data });
        },
      }),
      add: async (entry: Record<string, any>) => {
        auditLogs.push(entry);
        return { id: `audit_${auditLogs.length}` };
      },
    }),
  };
  const adminAuth = {
    verifyIdToken: vi.fn().mockImplementation(async (_token: string, checkRevoked?: boolean) => {
      if (checkRevoked && verifyRevoked) {
        const err: any = new Error('Token has been revoked');
        err.code = 'auth/id-token-revoked';
        throw err;
      }
      return { uid: 'uid_real_admin', email: 'admin@folicue.ai', email_verified: true, iat: Math.floor(Date.now() / 1000) };
    }),
    setCustomUserClaims: vi.fn().mockImplementation(async (uid: string, claims: Record<string, any>) => {
      customClaimsCalls.push({ uid, claims });
    }),
    revokeRefreshTokens: vi.fn().mockImplementation(async (uid: string) => {
      revokedRefreshUsers.push(uid);
    }),
  };
  return {
    firebaseAdmin: {
      get adminDb() {
        return dbEnabled ? adminDb : null;
      },
      adminAuth,
      adminMessaging: null,
      adminStorage: null,
    },
    setDbEnabled: (enabled: boolean) => {
      dbEnabled = enabled;
    },
    setVerifyRevoked: (revoked: boolean) => {
      verifyRevoked = revoked;
    },
    setRoleDoc: (uid: string, data: Record<string, any>) => getCol('userRoles').set(uid, data),
    getRoleDoc: (uid: string) => getCol('userRoles').get(uid),
    getAuditLogs: () => [...auditLogs],
    getRevokedRefreshUsers: () => [...revokedRefreshUsers],
    getCustomClaimsCalls: () => [...customClaimsCalls],
    clear: () => {
      store.clear();
      auditLogs.length = 0;
      revokedRefreshUsers.length = 0;
      customClaimsCalls.length = 0;
      dbEnabled = true;
      verifyRevoked = false;
    },
  };
});

vi.mock('../src/services/firebase-admin', () => ({
  firebaseAdmin: mockRoleDb.firebaseAdmin,
}));

import {
  resolveAuthoritativeRole,
  requireRole,
  requireRevocationCheck,
  setAuthoritativeUserRole,
} from '../src/server/authMiddleware';

describe('SEC-03 — No Hardcoded Admin Email & Authoritative Role Revocation', () => {
  beforeEach(() => {
    mockRoleDb.clear();
  });

  it('never grants admin based on hardcoded email address', async () => {
    const role = await resolveAuthoritativeRole(
      'uid_any_user',
      'nareshchandu27@gmail.com',
      true,
      {}
    );
    expect(role).toBe('member');
  });

  it('storage.rules contains no hardcoded admin email', () => {
    const storageRules = fs.readFileSync(path.resolve(process.cwd(), 'storage.rules'), 'utf8');
    expect(storageRules).not.toContain('nareshchandu27@gmail.com');
  });

  it('overrides stale admin custom claims when userRoles/{uid} is revoked or missing', async () => {
    // 1. Stale claim says admin, but userRoles/{uid} is marked revoked: true
    mockRoleDb.setRoleDoc('uid_revoked_admin', { role: 'admin', revoked: true });
    const resolved = await resolveAuthoritativeRole(
      'uid_revoked_admin',
      'admin@folicue.ai',
      true,
      { role: 'admin', admin: true }
    );
    expect(resolved).toBe('member');

    // 2. Privileged route middleware (requireRole('admin')) rejects stale claim when userRoles/{uid} is missing
    const req: any = {
      user: { uid: 'uid_stale_claim', email: 'stale@folicue.ai', emailVerified: true, role: 'admin' },
    };
    let statusCode = 0;
    let body: any = null;
    const res: any = {
      status(code: number) {
        statusCode = code;
        return this;
      },
      json(payload: any) {
        body = payload;
        return this;
      },
    };
    let nextCalled = false;

    await requireRole('admin')(req, res, () => {
      nextCalled = true;
    });

    expect(nextCalled).toBe(false);
    expect(statusCode).toBe(403);
    expect(body?.error).toMatch(/insufficient permissions/i);
  });

  it('allows privileged access when server-side userRoles/{uid} grants admin', async () => {
    mockRoleDb.setRoleDoc('uid_real_admin', { role: 'admin', revoked: false });

    const req: any = {
      user: { uid: 'uid_real_admin', email: 'admin@folicue.ai', emailVerified: true, role: 'member' },
    };
    let statusCode = 0;
    const res: any = {
      status(code: number) {
        statusCode = code;
        return this;
      },
      json() {
        return this;
      },
    };
    let nextCalled = false;

    await requireRole('admin')(req, res, () => {
      nextCalled = true;
    });

    expect(nextCalled).toBe(true);
    expect(statusCode).toBe(0);
    expect(req.user.role).toBe('admin');
  });

  it('SEC-04: requireRevocationCheck & requireRole reject revoked tokens (401) and stale tokens before roleUpdatedAtMs (401)', async () => {
    mockRoleDb.setRoleDoc('uid_real_admin', {
      role: 'admin',
      revoked: false,
      roleUpdatedAtMs: Date.now() + 60_000,
    });

    // Stale token minted before roleUpdatedAtMs -> 401
    const staleReq: any = {
      user: { uid: 'uid_real_admin', email: 'admin@folicue.ai', emailVerified: true, role: 'admin' },
      tokenIatMs: Date.now() - 10_000,
    };
    let statusCode = 0;
    const res: any = {
      status(code: number) {
        statusCode = code;
        return this;
      },
      json() {
        return this;
      },
    };
    let nextCalled = false;
    await requireRole('admin')(staleReq, res, () => {
      nextCalled = true;
    });
    expect(nextCalled).toBe(false);
    expect(statusCode).toBe(401);

    // Revoked token -> 401 from requireRevocationCheck
    mockRoleDb.setVerifyRevoked(true);
    const revokedReq: any = {
      user: { uid: 'uid_real_admin', email: 'admin@folicue.ai', emailVerified: true, role: 'member' },
      authToken: 'revoked_jwt_token',
    };
    statusCode = 0;
    await requireRevocationCheck(revokedReq, res, () => {
      nextCalled = true;
    });
    expect(nextCalled).toBe(false);
    expect(statusCode).toBe(401);
  });

  it('SEC-04: requireRole fails closed (503) when server-side role store is unavailable', async () => {
    mockRoleDb.setDbEnabled(false);
    const req: any = {
      user: { uid: 'uid_real_admin', email: 'admin@folicue.ai', emailVerified: true, role: 'admin' },
    };
    let statusCode = 0;
    const res: any = {
      status(code: number) {
        statusCode = code;
        return this;
      },
      json() {
        return this;
      },
    };
    let nextCalled = false;
    await requireRole('admin')(req, res, () => {
      nextCalled = true;
    });
    expect(nextCalled).toBe(false);
    expect(statusCode).toBe(503);
  });

  it('SEC-04: setAuthoritativeUserRole updates role record, claims, revokes refresh tokens, and writes audit log', async () => {
    const res = await setAuthoritativeUserRole({
      targetUid: 'uid_target_mod',
      newRole: 'moderator',
      changedBy: 'uid_super_admin',
      reason: 'promoted_community_lead',
    });

    expect(res.newRole).toBe('moderator');
    expect(mockRoleDb.getRoleDoc('uid_target_mod')?.role).toBe('moderator');
    expect(mockRoleDb.getCustomClaimsCalls()).toEqual([
      { uid: 'uid_target_mod', claims: { role: 'moderator', admin: false, moderator: true } },
    ]);
    expect(mockRoleDb.getRevokedRefreshUsers()).toEqual(['uid_target_mod']);
    expect(mockRoleDb.getAuditLogs()).toHaveLength(1);
    expect(mockRoleDb.getAuditLogs()[0]).toMatchObject({
      targetUid: 'uid_target_mod',
      previousRole: 'member',
      newRole: 'moderator',
      revoked: false,
      changedBy: 'uid_super_admin',
      reason: 'promoted_community_lead',
    });
  });
});
