import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  mockVerifyIdToken,
  mockSetCustomUserClaims,
  mockRevokeRefreshTokens,
  mockDeleteUser,
  mockRoleDocGet,
  mockRoleDocSet,
  mockLegacyAdminDocGet,
  mockAuditAdd,
  mockJobGet,
  mockJobSet,
  mockDeleteBatchDocs,
} = vi.hoisted(() => ({
  mockVerifyIdToken: vi.fn(),
  mockSetCustomUserClaims: vi.fn(),
  mockRevokeRefreshTokens: vi.fn(),
  mockDeleteUser: vi.fn(),
  mockRoleDocGet: vi.fn(),
  mockRoleDocSet: vi.fn(),
  mockLegacyAdminDocGet: vi.fn(),
  mockAuditAdd: vi.fn(),
  mockJobGet: vi.fn(),
  mockJobSet: vi.fn(),
  mockDeleteBatchDocs: vi.fn(),
}));

const { mockCollections } = vi.hoisted(() => ({
  mockCollections: new Map<string, Array<{ id: string; data: Record<string, unknown> }>>(),
}));

vi.mock('../src/services/firebase-admin', () => {
  const makeBatch = () => {
    const ops: Array<() => void> = [];
    return {
      delete: (ref: { __col: string; __id: string }) => {
        ops.push(() => {
          mockDeleteBatchDocs(ref.__col, ref.__id);
          const arr = mockCollections.get(ref.__col) || [];
          mockCollections.set(
            ref.__col,
            arr.filter((item) => item.id !== ref.__id)
          );
        });
      },
      update: (ref: { __col: string; __id: string }, patch: Record<string, unknown>) => {
        ops.push(() => {
          const arr = mockCollections.get(ref.__col) || [];
          mockCollections.set(
            ref.__col,
            arr.map((item) =>
              item.id === ref.__id ? { ...item, data: { ...item.data, ...patch } } : item
            )
          );
        });
      },
      commit: async () => {
        if (ops.length > 500) {
          throw new Error(`Firestore batch limit exceeded: ${ops.length}`);
        }
        for (const op of ops) op();
      },
    };
  };

  return {
    firebaseAdmin: {
      adminAuth: {
        verifyIdToken: mockVerifyIdToken,
        setCustomUserClaims: mockSetCustomUserClaims,
        revokeRefreshTokens: mockRevokeRefreshTokens,
        updateUser: vi.fn().mockResolvedValue(undefined),
        deleteUser: mockDeleteUser,
      },
      adminStorage: {
        bucket: () => ({
          getFiles: async () => [[], undefined],
        }),
      },
      adminDb: {
        batch: makeBatch,
        collection: (name: string) => {
          if (name === 'userRoles') {
            return {
              doc: (uid: string) => ({
                __col: 'userRoles',
                __id: uid,
                get: () => mockRoleDocGet(uid),
                set: (data: unknown, opts?: unknown) => mockRoleDocSet(uid, data, opts),
              }),
            };
          }
          if (name === 'admins') {
            return {
              doc: (uid: string) => ({
                __col: 'admins',
                __id: uid,
                get: () => mockLegacyAdminDocGet(uid),
              }),
            };
          }
          if (name === 'roleAuditLogs') {
            return {
              add: (entry: unknown) => mockAuditAdd(entry),
            };
          }
          if (name === 'accountDeletionJobs') {
            return {
              doc: (uid: string) => ({
                __col: 'accountDeletionJobs',
                __id: uid,
                get: () => mockJobGet(uid),
                set: (data: unknown, opts?: unknown) => mockJobSet(uid, data, opts),
              }),
            };
          }
          if (name === 'accountDeletionLocks') {
            return {
              doc: (uid: string) => ({
                __col: 'accountDeletionLocks',
                __id: uid,
                get: async () => ({ exists: false, data: () => undefined }),
                set: async () => undefined,
              }),
            };
          }
          return {
            doc: (id: string) => ({ __col: name, __id: id }),
            where: (field: string, _op: string, value: string) => ({
              limit: (lim: number) => ({
                get: async () => {
                  const arr = (mockCollections.get(name) || []).filter(
                    (d) => d.data[field] === value
                  );
                  const slice = arr.slice(0, lim);
                  return {
                    empty: slice.length === 0,
                    docs: slice.map((d) => ({
                      id: d.id,
                      ref: { __col: name, __id: d.id },
                      data: () => d.data,
                    })),
                  };
                },
              }),
            }),
          };
        },
      },
    },
  };
});

import {
  MAX_AUTH_HEADER_BYTES,
  authenticateUser,
  requireRecentAuth,
  requireRole,
  requireVerifiedEmail,
  resolveAuthoritativeRoleWithStatus,
  setAuthoritativeUserRole,
} from '../src/server/authMiddleware';
import {
  deleteCollectionInChunks,
  executeDurableAccountDeletion,
} from '../src/server/accountDeletionService';
import { firebaseAdmin } from '../src/services/firebase-admin';

function makeRes() {
  const res: any = {
    statusCode: 200,
    body: null,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: unknown) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

describe('SEC-06 through SEC-10 — Auth, Role & Account Deletion Hardening', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCollections.clear();
  });

  it('SEC-08: rejects oversized Authorization headers before verifyIdToken', async () => {
    const oversizedToken = 'a'.repeat(MAX_AUTH_HEADER_BYTES + 10);
    const req: any = {
      headers: { authorization: `Bearer ${oversizedToken}` },
    };
    const res = makeRes();
    const next = vi.fn();

    await authenticateUser(req, res, next);

    expect(res.statusCode).toBe(401);
    expect(res.body.error).toContain('maximum allowed size');
    expect(mockVerifyIdToken).not.toHaveBeenCalled();
    expect(next).not.toHaveBeenCalled();
  });

  it('SEC-07: fails closed (lookupFailed=true, member) when Firestore role lookup throws, ignoring stale admin claims', async () => {
    mockRoleDocGet.mockRejectedValueOnce(new Error('Firestore unavailable'));

    const resolution = await resolveAuthoritativeRoleWithStatus(
      'uid_admin_1',
      'admin@folicue.ai',
      true,
      { role: 'admin', admin: true }
    );

    expect(resolution).toEqual({ role: 'member', lookupFailed: true });

    // Full middleware flow: authenticateUser -> requireRole('admin') returns 503
    mockVerifyIdToken.mockResolvedValueOnce({
      uid: 'uid_admin_1',
      email: 'admin@folicue.ai',
      email_verified: true,
      role: 'admin',
      admin: true,
      iat: Math.floor(Date.now() / 1000),
      auth_time: Math.floor(Date.now() / 1000),
    });
    mockRoleDocGet.mockRejectedValueOnce(new Error('Firestore unavailable'));

    const req: any = { headers: { authorization: 'Bearer valid_token' } };
    const res = makeRes();
    const nextAuth = vi.fn();
    await authenticateUser(req, res, nextAuth);
    expect(nextAuth).toHaveBeenCalled();
    expect(req.roleLookupFailed).toBe(true);
    expect(req.user.role).toBe('member');

    const resRole = makeRes();
    const nextRole = vi.fn();
    await requireRole('admin')(req, resRole, nextRole);
    expect(resRole.statusCode).toBe(503);
    expect(nextRole).not.toHaveBeenCalled();
  });

  it('SEC-06: requireRecentAuth rejects stale or missing auth_time and allows recent reauth', () => {
    const nowMs = Date.now();
    const middleware = requireRecentAuth(5 * 60 * 1000);

    // Missing authTimeMs
    const reqMissing: any = { user: { uid: 'u1' } };
    const resMissing = makeRes();
    const nextMissing = vi.fn();
    middleware(reqMissing, resMissing, nextMissing);
    expect(resMissing.statusCode).toBe(401);
    expect(resMissing.body.code).toBe('RECENT_AUTH_REQUIRED');
    expect(nextMissing).not.toHaveBeenCalled();

    // Stale authTimeMs (10 minutes ago)
    const reqStale: any = { user: { uid: 'u1' }, authTimeMs: nowMs - 10 * 60 * 1000 };
    const resStale = makeRes();
    const nextStale = vi.fn();
    middleware(reqStale, resStale, nextStale);
    expect(resStale.statusCode).toBe(401);
    expect(resStale.body.code).toBe('RECENT_AUTH_REQUIRED');
    expect(nextStale).not.toHaveBeenCalled();

    // Fresh authTimeMs (30 seconds ago)
    const reqFresh: any = { user: { uid: 'u1' }, authTimeMs: nowMs - 30_000 };
    const resFresh = makeRes();
    const nextFresh = vi.fn();
    middleware(reqFresh, resFresh, nextFresh);
    expect(nextFresh).toHaveBeenCalled();
  });

  it('SEC-06: deleteCollectionInChunks deletes > 500 docs safely in <=400-doc batches', async () => {
    const docs = Array.from({ length: 950 }, (_, i) => ({
      id: `plant_${i}`,
      data: { userId: 'uid_bulk' },
    }));
    mockCollections.set('plants', docs);

    const deleted = await deleteCollectionInChunks(
      firebaseAdmin!.adminDb!,
      'plants',
      'userId',
      'uid_bulk',
      400
    );

    expect(deleted).toBe(950);
    expect(mockCollections.get('plants')).toHaveLength(0);
  });

  it('SEC-06: executeDurableAccountDeletion persists job state and deletes auth user', async () => {
    mockCollections.set('plants', [
      { id: 'p1', data: { userId: 'uid_del' } },
      { id: 'p2', data: { userId: 'uid_del' } },
    ]);
    mockJobGet.mockResolvedValue({ exists: false });
    mockJobSet.mockResolvedValue(undefined);
    mockDeleteUser.mockResolvedValue(undefined);

    const cleanupSpy = vi.fn();
    const result = await executeDurableAccountDeletion({
      uid: 'uid_del',
      email: 'del@folicue.ai',
      onCleanupNewsletter: cleanupSpy,
    });

    expect(result.status).toBe('completed');
    expect(result.deletedCounts.plants).toBe(2);
    expect(result.deletedCollections).toContain('plants');
    expect(result.deletedCollections).toContain('firebaseAuth');
    expect(cleanupSpy).toHaveBeenCalledWith('del@folicue.ai');
    expect(mockDeleteUser).toHaveBeenCalledWith('uid_del');
    expect(mockJobSet).toHaveBeenCalledWith(
      'uid_del',
      expect.objectContaining({ status: 'completed' }),
      { merge: true }
    );
  });

  it('SEC-09: setAuthoritativeUserRole writes actorUid, targetUid, previousRole, newRole, and timestamp to roleAuditLogs', async () => {
    mockRoleDocGet.mockResolvedValueOnce({
      exists: true,
      data: () => ({ role: 'member' }),
    });
    mockRoleDocSet.mockResolvedValueOnce(undefined);
    mockSetCustomUserClaims.mockResolvedValueOnce(undefined);
    mockRevokeRefreshTokens.mockResolvedValueOnce(undefined);
    mockAuditAdd.mockResolvedValueOnce({ id: 'audit_1' });

    await setAuthoritativeUserRole({
      targetUid: 'uid_target',
      newRole: 'moderator',
      changedBy: 'uid_actor',
      reason: 'admin_api_role_assignment',
    });

    expect(mockAuditAdd).toHaveBeenCalledWith(
      expect.objectContaining({
        actorUid: 'uid_actor',
        targetUid: 'uid_target',
        previousRole: 'member',
        newRole: 'moderator',
        timestamp: expect.any(String),
      })
    );
  });

  it('SEC-10: requireVerifiedEmail enforces 403 for unverified emails and allows verified emails', () => {
    const reqUnverified: any = {
      user: { uid: 'u1', email: 'u1@example.com', emailVerified: false, role: 'member' },
    };
    const resUnverified = makeRes();
    const nextUnverified = vi.fn();
    requireVerifiedEmail(reqUnverified, resUnverified, nextUnverified);
    expect(resUnverified.statusCode).toBe(403);
    expect(nextUnverified).not.toHaveBeenCalled();

    const reqVerified: any = {
      user: { uid: 'u1', email: 'u1@example.com', emailVerified: true, role: 'member' },
    };
    const resVerified = makeRes();
    const nextVerified = vi.fn();
    requireVerifiedEmail(reqVerified, resVerified, nextVerified);
    expect(nextVerified).toHaveBeenCalled();
  });

  it('Authoritative Roles: ignores stale admin/moderator claims when userRoles/{uid} is deleted, revoked, or legacy-only', async () => {
    // Deleted userRoles doc -> member even with stale admin/moderator claims
    mockRoleDocGet.mockResolvedValueOnce({ exists: false });
    mockLegacyAdminDocGet.mockResolvedValueOnce({ exists: true }); // legacy admins doc must be ignored

    const deletedRes = await resolveAuthoritativeRoleWithStatus(
      'uid_deleted_role',
      'oldadmin@folicue.ai',
      true,
      { role: 'admin', admin: true, moderator: true }
    );
    expect(deletedRes).toEqual({ role: 'member', lookupFailed: false });

    // Revoked userRoles doc -> member even with stale claims
    mockRoleDocGet.mockResolvedValueOnce({
      exists: true,
      data: () => ({ role: 'admin', revoked: true }),
    });
    const revokedRes = await resolveAuthoritativeRoleWithStatus(
      'uid_revoked_role',
      'revoked@folicue.ai',
      true,
      { role: 'admin', admin: true }
    );
    expect(revokedRes).toEqual({ role: 'member', lookupFailed: false });
  });
});
