import crypto from 'node:crypto';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { firebaseAdmin } from '../services/firebase-admin';
import { checkContentSafety } from '../utils/moderation';
import type { CommunityRole } from '../types/forum';
import { setAuthoritativeUserRole, type AuthenticatedUser } from './authMiddleware';
import {
  buildSearchTokens,
  computeTrendingScore,
  matchesAllQueryTokens,
  parseSearchQuery,
} from './communitySearch';

export class CommunityServiceError extends Error {
  constructor(
    message: string,
    public statusCode: number = 400
  ) {
    super(message);
    this.name = 'CommunityServiceError';
  }
}

function getDb() {
  if (!firebaseAdmin?.adminDb) {
    throw new CommunityServiceError('Database service unavailable.', 503);
  }
  return firebaseAdmin.adminDb;
}

function getAuthAdmin() {
  if (!firebaseAdmin?.adminAuth) {
    throw new CommunityServiceError('Authentication service unavailable.', 503);
  }
  return firebaseAdmin.adminAuth;
}

function isModOrAdmin(role: CommunityRole): boolean {
  return role === 'moderator' || role === 'admin';
}

export function isOwnedCommunityPath(
  uid: string,
  storagePath?: string | null,
  scope?: 'posts' | 'comments' | 'tips'
): boolean {
  if (!storagePath) return true;
  if (!uid || storagePath.includes('..') || storagePath.includes('\\')) return false;
  const allowedPrefix = `community/${uid}/`;
  if (!storagePath.startsWith(allowedPrefix)) return false;
  if (scope && !storagePath.startsWith(`${allowedPrefix}${scope}/`)) return false;
  return true;
}

export function assertOwnedCommunityPath(
  uid: string,
  storagePath?: string | null,
  scope?: 'posts' | 'comments' | 'tips'
): void {
  if (!isOwnedCommunityPath(uid, storagePath, scope)) {
    throw new CommunityServiceError('Invalid media ownership.', 403);
  }
}

async function safeDeleteStorageObject(
  storagePath?: string | null,
  expectedOwnerUid?: string,
  scope?: 'posts' | 'comments' | 'tips'
) {
  if (!storagePath || !firebaseAdmin?.adminStorage) return;
  if (!expectedOwnerUid || !isOwnedCommunityPath(expectedOwnerUid, storagePath, scope)) {
    console.warn('Blocked unauthorized storage cleanup attempt for', storagePath);
    return;
  }
  try {
    const bucket = firebaseAdmin.adminStorage.bucket();
    await bucket.file(storagePath).delete({ ignoreNotFound: true });
  } catch (err) {
    console.warn('Non-fatal storage cleanup warning for', storagePath, err);
  }
}

export type CommunityCursorOp =
  | 'posts'
  | 'posts_search'
  | 'comments'
  | 'tips'
  | 'tips_search';

export interface PageCursor {
  id: string;
  sortVal: number;
  createdAtMs: number;
  uid: string;
  op: CommunityCursorOp;
  contextHash: string;
  exp: number;
}

const CURSOR_TTL_MS = 60 * 60 * 1000; // 1 hour
let ephemeralCursorSecret: string | null = null;

function getCursorSigningSecret(): string {
  const configured =
    process.env.COMMUNITY_CURSOR_SECRET?.trim() ||
    process.env.RAZORPAY_WEBHOOK_SECRET?.trim() ||
    process.env.RAZORPAY_KEY_SECRET?.trim();
  if (configured) return configured;
  if (!ephemeralCursorSecret) {
    ephemeralCursorSecret = crypto.randomBytes(32).toString('hex');
  }
  return ephemeralCursorSecret;
}

export function buildCursorContextHash(context: Record<string, unknown>): string {
  const ordered = Object.keys(context)
    .sort()
    .reduce<Record<string, unknown>>((acc, key) => {
      acc[key] = context[key];
      return acc;
    }, {});
  return crypto.createHash('sha256').update(JSON.stringify(ordered)).digest('hex').slice(0, 24);
}

export function encodeCommunityCursor(
  cursor: Omit<PageCursor, 'exp'>,
  options?: { ttlMs?: number; nowMs?: number; secret?: string }
): string {
  const nowMs = options?.nowMs ?? Date.now();
  const ttlMs = options?.ttlMs ?? CURSOR_TTL_MS;
  const secret = options?.secret ?? getCursorSigningSecret();
  const fullCursor: PageCursor = {
    ...cursor,
    exp: nowMs + ttlMs,
  };
  const encodedPayload = Buffer.from(JSON.stringify(fullCursor), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encodedPayload).digest('base64url');
  return `${encodedPayload}.${sig}`;
}

export function decodeCommunityCursor(
  raw: string | undefined,
  expected: { uid: string; op: CommunityCursorOp; contextHash: string },
  options?: { nowMs?: number; secret?: string }
): PageCursor | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) {
    throw new CommunityServiceError('Invalid or expired pagination cursor.', 400);
  }

  const parts = trimmed.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    throw new CommunityServiceError('Invalid or expired pagination cursor.', 400);
  }
  const [encodedPayload, providedSig] = parts;
  const secret = options?.secret ?? getCursorSigningSecret();
  const expectedSig = crypto.createHmac('sha256', secret).update(encodedPayload).digest('base64url');

  let providedBuf: Buffer;
  let expectedBuf: Buffer;
  try {
    providedBuf = Buffer.from(providedSig, 'base64url');
    expectedBuf = Buffer.from(expectedSig, 'base64url');
  } catch {
    throw new CommunityServiceError('Invalid or expired pagination cursor.', 400);
  }

  if (
    providedBuf.length === 0 ||
    providedBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(providedBuf, expectedBuf)
  ) {
    throw new CommunityServiceError('Invalid or expired pagination cursor.', 400);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8'));
  } catch {
    throw new CommunityServiceError('Invalid or expired pagination cursor.', 400);
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new CommunityServiceError('Invalid or expired pagination cursor.', 400);
  }
  const c = parsed as Record<string, unknown>;
  const nowMs = options?.nowMs ?? Date.now();

  if (
    typeof c.id !== 'string' ||
    c.id.length === 0 ||
    c.id.length > 128 ||
    !/^[a-zA-Z0-9_-]+$/.test(c.id) ||
    typeof c.sortVal !== 'number' ||
    !Number.isFinite(c.sortVal) ||
    typeof c.createdAtMs !== 'number' ||
    !Number.isFinite(c.createdAtMs) ||
    c.createdAtMs < 0 ||
    c.createdAtMs > nowMs + 86_400_000 ||
    typeof c.exp !== 'number' ||
    !Number.isFinite(c.exp) ||
    c.exp < nowMs ||
    c.uid !== expected.uid ||
    c.op !== expected.op ||
    c.contextHash !== expected.contextHash
  ) {
    throw new CommunityServiceError('Invalid or expired pagination cursor.', 400);
  }

  return c as unknown as PageCursor;
}

function toMillis(ts: any): number {
  if (!ts) return 0;
  if (typeof ts.toMillis === 'function') return ts.toMillis();
  if (ts instanceof Date) return ts.getTime();
  if (typeof ts._seconds === 'number') return ts._seconds * 1000;
  return 0;
}

/**
 * Creates a deterministic in-app notification so retried backend operations
 * never produce duplicate notifications.
 */
async function createDeterministicNotification(params: {
  id: string;
  userId: string;
  title: string;
  body: string;
  type: 'info' | 'success' | 'warning' | 'error' | 'reminder';
  link?: string;
  postId?: string;
  eventType: string;
}) {
  const db = getDb();
  const notifRef = db.collection('notifications').doc(params.id);
  try {
    await notifRef.create({
      userId: params.userId,
      title: params.title,
      body: params.body,
      type: params.type,
      link: params.link || null,
      postId: params.postId || null,
      eventType: params.eventType,
      read: false,
      createdAt: FieldValue.serverTimestamp(),
    });
  } catch (err: any) {
    // gRPC code 6 = ALREADY_EXISTS -> idempotent no-op on retries
    if (err?.code === 6 || String(err?.message || '').includes('ALREADY_EXISTS')) {
      return;
    }
    console.warn('Non-fatal notification creation warning:', err?.message || err);
  }
}

// Durable Firestore-backed submission deduplication & idempotency guard
const IDEMPOTENCY_COLLECTION = 'communityIdempotency';

function buildIdempotencyDocId(
  uid: string,
  scope: string,
  fingerprint: string,
  idempotencyKey?: string
): string {
  const rawKey = idempotencyKey
    ? `idem:${uid}:${scope}:${idempotencyKey}`
    : `hash:${uid}:${scope}:${crypto.createHash('sha256').update(fingerprint).digest('hex').slice(0, 24)}`;
  return crypto.createHash('sha256').update(rawKey).digest('hex');
}

async function checkAndRecordSubmission(
  uid: string,
  scope: string,
  fingerprint: string,
  idempotencyKey?: string
): Promise<string | null> {
  const db = getDb();
  const docId = buildIdempotencyDocId(uid, scope, fingerprint, idempotencyKey);
  try {
    const snap = await db.collection(IDEMPOTENCY_COLLECTION).doc(docId).get();
    if (!snap.exists) return null;
    const data = snap.data();
    const now = Date.now();
    if (
      data &&
      data.uid === uid &&
      data.scope === scope &&
      typeof data.expiresAtMs === 'number' &&
      data.expiresAtMs > now &&
      typeof data.createdId === 'string'
    ) {
      return data.createdId;
    }
  } catch (err) {
    console.warn('Idempotency lookup warning:', err);
  }
  return null;
}

async function saveSubmissionRecord(
  uid: string,
  scope: string,
  fingerprint: string,
  createdId: string,
  idempotencyKey?: string
): Promise<void> {
  const db = getDb();
  const docId = buildIdempotencyDocId(uid, scope, fingerprint, idempotencyKey);
  const ttlMs = idempotencyKey ? 24 * 60 * 60 * 1000 : 15_000;
  const expiresAtMs = Date.now() + ttlMs;
  try {
    await db
      .collection(IDEMPOTENCY_COLLECTION)
      .doc(docId)
      .set(
        {
          uid,
          scope,
          createdId,
          expiresAtMs,
          expiresAt: new Date(expiresAtMs),
          updatedAtMs: Date.now(),
        },
        { merge: true }
      );
  } catch (err) {
    console.warn('Idempotency save warning:', err);
  }
}

async function resolveAuthorDisplay(actor: AuthenticatedUser): Promise<{
  userName: string;
  userAvatar: string | null;
}> {
  const db = getDb();
  let userName = actor.email ? actor.email.split('@')[0] : 'Botanist';
  let userAvatar: string | null = null;

  try {
    const userDoc = await db.collection('users').doc(actor.uid).get();
    if (userDoc.exists) {
      const data = userDoc.data();
      if (typeof data?.displayName === 'string' && data.displayName.trim()) {
        userName = data.displayName.trim();
      }
      if (typeof data?.photoURL === 'string' && data.photoURL.trim()) {
        userAvatar = data.photoURL.trim();
      }
    }
  } catch {
    // Non-fatal
  }

  try {
    const authUser = await getAuthAdmin().getUser(actor.uid);
    if (authUser.displayName && userName === (actor.email ? actor.email.split('@')[0] : 'Botanist')) {
      userName = authUser.displayName;
    }
    if (!userAvatar && authUser.photoURL) {
      userAvatar = authUser.photoURL;
    }
  } catch {
    // Non-fatal
  }

  return { userName, userAvatar };
}

/**
 * 1. Provision or revoke a user's authoritative Community role (Admin-only).
 */
export async function assignCommunityRole(
  actor: AuthenticatedUser,
  targetUid: string,
  role: CommunityRole
) {
  if (actor.role !== 'admin') {
    throw new CommunityServiceError('Only administrators can manage roles.', 403);
  }

  const authAdmin = getAuthAdmin();
  getDb();

  let targetUser;
  try {
    targetUser = await authAdmin.getUser(targetUid);
  } catch {
    throw new CommunityServiceError('Target user not found.', 404);
  }

  const result = await setAuthoritativeUserRole({
    targetUid,
    newRole: role,
    changedBy: actor.uid,
    revoke: role === 'member',
    email: targetUser.email ?? null,
    reason: 'admin_api_role_assignment',
  });

  return {
    uid: result.uid,
    role: result.newRole,
    previousRole: result.previousRole,
    changedAt: result.changedAt,
  };
}

/**
 * 2. Cursor-paginated forum feed + bounded pinned posts + search.
 */
export async function listForumPosts(
  actor: AuthenticatedUser | null,
  options: {
    sort?: 'newest' | 'trending' | 'unanswered' | 'solved' | 'my-posts';
    category?: string;
    q?: string;
    limit?: number;
    cursor?: string;
  } = {}
) {
  const db = getDb();
  const pageSize = Math.min(50, Math.max(1, Number(options.limit) || 20));
  const sort = options.sort || 'trending';
  const category = options.category && options.category !== 'all' ? options.category : null;
  const isMod = actor ? isModOrAdmin(actor.role) : false;
  const rawQuery = (options.q || '').trim();
  const cursorUid = actor?.uid || 'anonymous';
  const cursorOp: CommunityCursorOp = rawQuery ? 'posts_search' : 'posts';
  const cursorContextHash = buildCursorContextHash({
    sort,
    category: category || 'all',
    q: rawQuery.toLowerCase(),
  });
  const parsedCursor = decodeCommunityCursor(options.cursor, {
    uid: cursorUid,
    op: cursorOp,
    contextHash: cursorContextHash,
  });

  const visibleStatuses = isMod ? ['active', 'flagged', 'hidden'] : ['active', 'flagged'];

  // Fetch bounded pinned posts separately on initial page load (no cursor, no search)
  let pinnedPosts: any[] = [];
  if (!parsedCursor && !rawQuery && sort !== 'my-posts') {
    let pinnedQuery: FirebaseFirestore.Query = db
      .collection('forumPosts')
      .where('status', 'in', visibleStatuses)
      .where('isPinned', '==', true);
    if (category) {
      pinnedQuery = pinnedQuery.where('category', '==', category);
    }
    const pinnedSnap = await pinnedQuery.orderBy('createdAt', 'desc').limit(10).get();
    pinnedPosts = pinnedSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  }

  // Search mode: token index lookup + multi-word intersection
  if (rawQuery) {
    const { tokens, primaryToken } = parseSearchQuery(rawQuery);
    if (!primaryToken) {
      return { posts: [], pinnedPosts: [], nextCursor: null, hasMore: false };
    }

    let searchQuery: FirebaseFirestore.Query = db
      .collection('forumPosts')
      .where('status', 'in', visibleStatuses)
      .where('searchTokens', 'array-contains', primaryToken);

    if (category) {
      searchQuery = searchQuery.where('category', '==', category);
    }

    searchQuery = searchQuery.orderBy('createdAt', 'desc');
    if (parsedCursor) {
      const cursorSnap = await db.collection('forumPosts').doc(parsedCursor.id).get();
      if (cursorSnap.exists) {
        searchQuery = searchQuery.startAfter(cursorSnap);
      } else {
        searchQuery = searchQuery.startAfter(Timestamp.fromMillis(parsedCursor.createdAtMs));
      }
    }

    const candidateLimit = Math.min(100, pageSize * 3);
    const snap = await searchQuery.limit(candidateLimit).get();
    const matched = snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter((post: any) =>
        matchesAllQueryTokens([post.title, post.content, post.plantTag, post.userName], tokens)
      );

    const pageItems = matched.slice(0, pageSize);
    const lastDoc = snap.docs[snap.docs.length - 1];
    const hasMore = snap.docs.length === candidateLimit || matched.length > pageSize;
    const nextCursor =
      hasMore && lastDoc
        ? encodeCommunityCursor({
            id: lastDoc.id,
            sortVal: toMillis(lastDoc.data().createdAt),
            createdAtMs: toMillis(lastDoc.data().createdAt),
            uid: cursorUid,
            op: cursorOp,
            contextHash: cursorContextHash,
          })
        : null;

    const likedSet = await getLikedPostIdSet(actor?.uid, [...pinnedPosts, ...pageItems].map((p) => p.id));
    return {
      posts: pageItems.map((p: any) => ({ ...p, hasLiked: likedSet.has(p.id) })),
      pinnedPosts: [],
      nextCursor,
      hasMore,
    };
  }

  // Standard feed query with cursor pagination
  let query: FirebaseFirestore.Query = db
    .collection('forumPosts')
    .where('status', 'in', visibleStatuses);

  if (category) {
    query = query.where('category', '==', category);
  }

  if (sort === 'my-posts') {
    if (!actor) {
      return { posts: [], pinnedPosts: [], nextCursor: null, hasMore: false };
    }
    query = query.where('userId', '==', actor.uid);
  } else if (sort === 'unanswered') {
    query = query.where('category', '==', 'question').where('commentsCount', '==', 0);
  } else if (sort === 'solved') {
    query = query.where('isSolved', '==', true);
  }

  const orderField = sort === 'trending' ? 'trendingScore' : 'createdAt';
  query = query.orderBy(orderField, 'desc');
  if (orderField === 'trendingScore') {
    query = query.orderBy('createdAt', 'desc');
  }

  if (parsedCursor) {
    const cursorSnap = await db.collection('forumPosts').doc(parsedCursor.id).get();
    if (cursorSnap.exists) {
      query = query.startAfter(cursorSnap);
    } else if (orderField === 'trendingScore') {
      query = query.startAfter(parsedCursor.sortVal, Timestamp.fromMillis(parsedCursor.createdAtMs));
    } else {
      query = query.startAfter(Timestamp.fromMillis(parsedCursor.createdAtMs));
    }
  }

  // Fetch pageSize + 1 to reliably determine hasMore without extra count query
  const snap = await query.limit(pageSize + 1).get();
  const hasMore = snap.docs.length > pageSize;
  const pageDocs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
  const posts = pageDocs.map((d) => ({ id: d.id, ...d.data() }));

  const lastDoc = pageDocs[pageDocs.length - 1];
  const nextCursor =
    hasMore && lastDoc
      ? encodeCommunityCursor({
          id: lastDoc.id,
          sortVal:
            orderField === 'trendingScore'
              ? Number(lastDoc.data().trendingScore) || 0
              : toMillis(lastDoc.data().createdAt),
          createdAtMs: toMillis(lastDoc.data().createdAt),
          uid: cursorUid,
          op: cursorOp,
          contextHash: cursorContextHash,
        })
      : null;

  const allIds = [...pinnedPosts, ...posts].map((p: any) => p.id);
  const likedSet = await getLikedPostIdSet(actor?.uid, allIds);

  return {
    posts: posts.map((p: any) => ({ ...p, hasLiked: likedSet.has(p.id) })),
    pinnedPosts: pinnedPosts.map((p: any) => ({ ...p, hasLiked: likedSet.has(p.id) })),
    nextCursor,
    hasMore,
  };
}

async function getLikedPostIdSet(uid: string | undefined, postIds: string[]): Promise<Set<string>> {
  const set = new Set<string>();
  if (!uid || postIds.length === 0) return set;
  const db = getDb();
  const uniqueIds = Array.from(new Set(postIds.filter(Boolean)));
  const refs = uniqueIds.map((id) => db.collection('forumLikes').doc(`${uid}_${id}`));
  try {
    const snaps = await db.getAll(...refs);
    snaps.forEach((s) => {
      if (s.exists) {
        const targetId = s.data()?.targetId;
        if (targetId) set.add(targetId);
      }
    });
  } catch {
    // Non-fatal
  }
  return set;
}

/**
 * Fetch a single discussion by ID (supports direct shared URLs `/community?post=<id>`).
 */
export async function getForumPostById(actor: AuthenticatedUser | null, postId: string) {
  const db = getDb();
  const snap = await db.collection('forumPosts').doc(postId).get();
  if (!snap.exists) {
    throw new CommunityServiceError('Discussion not found.', 404);
  }
  const data = snap.data()!;
  const isMod = actor ? isModOrAdmin(actor.role) : false;

  if (data.status === 'deleted') {
    throw new CommunityServiceError('Discussion has been removed.', 404);
  }
  if (data.status === 'hidden' && !isMod && data.userId !== actor?.uid) {
    throw new CommunityServiceError('Discussion is not available.', 404);
  }

  const likedSet = await getLikedPostIdSet(actor?.uid, [snap.id]);
  return { id: snap.id, ...data, hasLiked: likedSet.has(snap.id) };
}

/**
 * 3. Create a new discussion post with materialized trendingScore and searchTokens.
 */
export async function createForumPost(
  actor: AuthenticatedUser,
  input: {
    title: string;
    content: string;
    category: 'question' | 'showcase' | 'tip' | 'discussion' | 'identification';
    photoUrl?: string | null;
    photoStoragePath?: string | null;
    plantTag?: string | null;
  },
  idempotencyKey?: string
) {
  const fingerprint = `${input.title.trim()}|${input.content.trim()}|${input.category}`;
  const duplicateId = await checkAndRecordSubmission(actor.uid, 'createPost', fingerprint, idempotencyKey);
  if (duplicateId) {
    return { id: duplicateId, deduplicated: true };
  }

  assertOwnedCommunityPath(actor.uid, input.photoStoragePath, 'posts');

  const safety = checkContentSafety(input.content, input.title);
  if (!safety.isSafe) {
    throw new CommunityServiceError(
      safety.warningMessage || 'Content violates community guidelines.',
      400
    );
  }

  const db = getDb();
  const { userName, userAvatar } = await resolveAuthorDisplay(actor);
  const nowMs = Date.now();
  const title = input.title.trim();
  const content = input.content.trim();
  const plantTag = input.plantTag?.trim() || null;

  const postRef = db.collection('forumPosts').doc();
  await postRef.set({
    userId: actor.uid,
    userName,
    userAvatar,
    authorRole: actor.role,
    title,
    content,
    category: input.category,
    photoUrl: input.photoUrl ?? null,
    photoStoragePath: input.photoStoragePath ?? null,
    plantTag,
    likesCount: 0,
    commentsCount: 0,
    trendingScore: computeTrendingScore({
      createdAtMs: nowMs,
      lastActivityMs: nowMs,
      likesCount: 0,
      commentsCount: 0,
    }),
    searchTokens: buildSearchTokens([title, content, plantTag, userName]),
    isPinned: false,
    isSolved: false,
    status: 'active',
    flagCount: 0,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });

  await saveSubmissionRecord(actor.uid, 'createPost', fingerprint, postRef.id, idempotencyKey);
  return { id: postRef.id };
}

/**
 * 4. Edit an authorized discussion post (author or moderator/admin).
 * Preserves author & createdAt, updates updatedAt, editedAt, searchTokens, and cleans up replaced Storage media.
 */
export async function updateForumPost(
  actor: AuthenticatedUser,
  postId: string,
  input: {
    title?: string;
    content?: string;
    category?: 'question' | 'showcase' | 'tip' | 'discussion' | 'identification';
    photoUrl?: string | null;
    photoStoragePath?: string | null;
    plantTag?: string | null;
  }
) {
  const db = getDb();
  const postRef = db.collection('forumPosts').doc(postId);
  const snap = await postRef.get();

  if (!snap.exists || snap.data()?.status === 'deleted') {
    throw new CommunityServiceError('Discussion not found.', 404);
  }

  const data = snap.data()!;
  if (data.userId !== actor.uid && !isModOrAdmin(actor.role)) {
    throw new CommunityServiceError('You are not authorized to edit this discussion.', 403);
  }

  if (input.photoStoragePath !== undefined && input.photoStoragePath !== data.photoStoragePath) {
    assertOwnedCommunityPath(actor.uid, input.photoStoragePath, 'posts');
  }

  const nextTitle = input.title !== undefined ? input.title.trim() : data.title;
  const nextContent = input.content !== undefined ? input.content.trim() : data.content;
  const nextPlantTag = input.plantTag !== undefined ? input.plantTag?.trim() || null : data.plantTag;

  const safety = checkContentSafety(nextContent, nextTitle);
  if (!safety.isSafe) {
    throw new CommunityServiceError(
      safety.warningMessage || 'Content violates community guidelines.',
      400
    );
  }

  const updates: Record<string, unknown> = {
    updatedAt: FieldValue.serverTimestamp(),
    editedAt: FieldValue.serverTimestamp(),
    searchTokens: buildSearchTokens([nextTitle, nextContent, nextPlantTag, data.userName]),
  };
  if (input.title !== undefined) updates.title = nextTitle;
  if (input.content !== undefined) updates.content = nextContent;
  if (input.category !== undefined) updates.category = input.category;
  if (input.photoUrl !== undefined) updates.photoUrl = input.photoUrl;
  if (input.photoStoragePath !== undefined) updates.photoStoragePath = input.photoStoragePath;
  if (input.plantTag !== undefined) updates.plantTag = nextPlantTag;

  await postRef.update(updates);

  // Clean up old Storage image if replaced or removed
  if (
    input.photoStoragePath !== undefined &&
    data.photoStoragePath &&
    data.photoStoragePath !== input.photoStoragePath
  ) {
    await safeDeleteStorageObject(data.photoStoragePath, data.userId, 'posts');
  }

  return { id: postId, updated: true };
}

/**
 * 5. Delete an authorized discussion post (author or moderator/admin).
 * Preserves moderation evidence via soft-removal if reports exist; otherwise deletes post + comments + media.
 */
export async function deleteForumPost(actor: AuthenticatedUser, postId: string) {
  const db = getDb();
  const postRef = db.collection('forumPosts').doc(postId);
  const snap = await postRef.get();

  if (!snap.exists || snap.data()?.status === 'deleted') {
    throw new CommunityServiceError('Discussion not found.', 404);
  }

  const data = snap.data()!;
  if (data.userId !== actor.uid && !isModOrAdmin(actor.role)) {
    throw new CommunityServiceError('You are not authorized to delete this discussion.', 403);
  }

  const reportsSnap = await db
    .collection('forumReports')
    .where('postId', '==', postId)
    .limit(1)
    .get();

  if (!reportsSnap.empty) {
    // Soft-remove so moderation evidence remains auditable
    await postRef.update({
      status: 'deleted',
      isPinned: false,
      deletedAt: FieldValue.serverTimestamp(),
      deletedBy: actor.uid,
      searchTokens: [],
    });
    await safeDeleteStorageObject(data.photoStoragePath, data.userId, 'posts');
    return { id: postId, deleted: true, softDeleted: true };
  }

  // Delete comments & their media, then post & its media
  const commentsSnap = await postRef.collection('comments').get();
  const mediaToDelete: Array<{ path: string; ownerUid: string; scope: 'posts' | 'comments' }> = [];
  if (data.photoStoragePath) {
    mediaToDelete.push({ path: data.photoStoragePath, ownerUid: data.userId, scope: 'posts' });
  }
  commentsSnap.docs.forEach((doc) => {
    const cData = doc.data();
    const cPath = cData?.photoStoragePath;
    if (cPath && cData?.userId) {
      mediaToDelete.push({ path: cPath, ownerUid: cData.userId, scope: 'comments' });
    }
  });

  const batch = db.batch();
  commentsSnap.docs.forEach((doc) => batch.delete(doc.ref));
  batch.delete(postRef);
  await batch.commit();

  await Promise.all(
    mediaToDelete.map((m) => safeDeleteStorageObject(m.path, m.ownerUid, m.scope))
  );

  return { id: postId, deleted: true, softDeleted: false };
}

/**
 * 6. Transaction-safe toggle post like using deterministic ID `${uid}_${postId}` + trendingScore update.
 */
export async function togglePostLike(actor: AuthenticatedUser, postId: string) {
  const db = getDb();
  const postRef = db.collection('forumPosts').doc(postId);
  const likeId = `${actor.uid}_${postId}`;
  const likeRef = db.collection('forumLikes').doc(likeId);

  return await db.runTransaction(async (tx) => {
    const [postSnap, likeSnap] = await Promise.all([tx.get(postRef), tx.get(likeRef)]);

    if (!postSnap.exists || postSnap.data()?.status === 'deleted') {
      throw new CommunityServiceError('Discussion not found.', 404);
    }

    const postData = postSnap.data()!;
    if (postData.status === 'hidden' && !isModOrAdmin(actor.role) && postData.userId !== actor.uid) {
      throw new CommunityServiceError('Discussion is not available.', 404);
    }

    const currentLikes = Math.max(0, Number(postData.likesCount) || 0);
    const commentsCount = Math.max(0, Number(postData.commentsCount) || 0);
    const createdAtMs = toMillis(postData.createdAt) || Date.now();
    const nowMs = Date.now();

    if (likeSnap.exists) {
      const nextLikes = Math.max(0, currentLikes - 1);
      tx.delete(likeRef);
      tx.update(postRef, {
        likesCount: nextLikes,
        trendingScore: computeTrendingScore({
          createdAtMs,
          lastActivityMs: nowMs,
          likesCount: nextLikes,
          commentsCount,
        }),
      });
      return { liked: false, likesCount: nextLikes };
    } else {
      const nextLikes = currentLikes + 1;
      tx.set(likeRef, {
        userId: actor.uid,
        targetId: postId,
        targetType: 'post',
        createdAt: FieldValue.serverTimestamp(),
      });
      tx.update(postRef, {
        likesCount: nextLikes,
        trendingScore: computeTrendingScore({
          createdAtMs,
          lastActivityMs: nowMs,
          likesCount: nextLikes,
          commentsCount,
        }),
      });
      return { liked: true, likesCount: nextLikes };
    }
  });
}

/**
 * 7. Pin/unpin a discussion post (Moderator/Admin only).
 */
export async function setPostPinned(
  actor: AuthenticatedUser,
  postId: string,
  isPinned: boolean
) {
  if (!isModOrAdmin(actor.role)) {
    throw new CommunityServiceError('Only moderators or administrators can pin discussions.', 403);
  }

  const db = getDb();
  const postRef = db.collection('forumPosts').doc(postId);
  const snap = await postRef.get();
  if (!snap.exists || snap.data()?.status === 'deleted') {
    throw new CommunityServiceError('Discussion not found.', 404);
  }

  await postRef.update({
    isPinned,
    updatedAt: FieldValue.serverTimestamp(),
  });

  return { id: postId, isPinned };
}

/**
 * 8. Hide/restore a discussion post (Moderator/Admin only).
 */
export async function setPostVisibility(
  actor: AuthenticatedUser,
  postId: string,
  status: 'active' | 'hidden'
) {
  if (!isModOrAdmin(actor.role)) {
    throw new CommunityServiceError('Only moderators or administrators can change post visibility.', 403);
  }

  const db = getDb();
  const postRef = db.collection('forumPosts').doc(postId);
  const snap = await postRef.get();
  if (!snap.exists || snap.data()?.status === 'deleted') {
    throw new CommunityServiceError('Discussion not found.', 404);
  }

  await postRef.update({
    status,
    updatedAt: FieldValue.serverTimestamp(),
  });

  return { id: postId, status };
}

/**
 * 9. Paginated comment retrieval (loads recent or cursor-paginated comments).
 */
export async function listPostComments(
  actor: AuthenticatedUser | null,
  postId: string,
  options: { limit?: number; cursor?: string } = {}
) {
  const db = getDb();
  const postSnap = await db.collection('forumPosts').doc(postId).get();
  if (!postSnap.exists || postSnap.data()?.status === 'deleted') {
    throw new CommunityServiceError('Discussion not found.', 404);
  }

  const postData = postSnap.data()!;
  const isMod = actor ? isModOrAdmin(actor.role) : false;
  if (postData.status === 'hidden' && !isMod && postData.userId !== actor?.uid) {
    throw new CommunityServiceError('Discussion is not available.', 404);
  }

  const pageSize = Math.min(50, Math.max(1, Number(options.limit) || 20));
  const cursorUid = actor?.uid || 'anonymous';
  const cursorContextHash = buildCursorContextHash({ postId });
  const parsedCursor = decodeCommunityCursor(options.cursor, {
    uid: cursorUid,
    op: 'comments',
    contextHash: cursorContextHash,
  });

  // Order descending so initial load returns the most recent comments; reverse for chronological display.
  // Cursor loads older comments!
  let query: FirebaseFirestore.Query = db
    .collection('forumPosts')
    .doc(postId)
    .collection('comments')
    .orderBy('createdAt', 'desc');

  if (parsedCursor) {
    const cursorSnap = await db
      .collection('forumPosts')
      .doc(postId)
      .collection('comments')
      .doc(parsedCursor.id)
      .get();
    if (cursorSnap.exists) {
      query = query.startAfter(cursorSnap);
    } else {
      query = query.startAfter(Timestamp.fromMillis(parsedCursor.createdAtMs));
    }
  }

  const snap = await query.limit(pageSize + 1).get();
  const hasMore = snap.docs.length > pageSize;
  const pageDocs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
  const oldestDoc = pageDocs[pageDocs.length - 1];

  const comments = pageDocs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((c: any) => isMod || c.status !== 'hidden' || c.userId === actor?.uid)
    .reverse();

  const nextCursor =
    hasMore && oldestDoc
      ? encodeCommunityCursor({
          id: oldestDoc.id,
          sortVal: toMillis(oldestDoc.data().createdAt),
          createdAtMs: toMillis(oldestDoc.data().createdAt),
          uid: cursorUid,
          op: 'comments',
          contextHash: cursorContextHash,
        })
      : null;

  return { comments, nextCursor, hasMore };
}

/**
 * 10. Transaction-safe comment creation. Atomically increments parent commentsCount,
 * updates trendingScore, and creates deterministic in-app notifications.
 */
export async function createComment(
  actor: AuthenticatedUser,
  postId: string,
  input: {
    content: string;
    photoUrl?: string | null;
    photoStoragePath?: string | null;
  },
  idempotencyKey?: string
) {
  const fingerprint = `${postId}|${input.content.trim()}`;
  const duplicateId = await checkAndRecordSubmission(actor.uid, 'createComment', fingerprint, idempotencyKey);
  if (duplicateId) {
    return { id: duplicateId, deduplicated: true };
  }

  assertOwnedCommunityPath(actor.uid, input.photoStoragePath, 'comments');

  const safety = checkContentSafety(input.content);
  if (!safety.isSafe) {
    throw new CommunityServiceError(
      safety.warningMessage || 'Content violates community guidelines.',
      400
    );
  }

  const db = getDb();
  const { userName, userAvatar } = await resolveAuthorDisplay(actor);
  const postRef = db.collection('forumPosts').doc(postId);
  const commentRef = postRef.collection('comments').doc();

  let postOwnerUid = '';
  let postTitle = '';

  await db.runTransaction(async (tx) => {
    const postSnap = await tx.get(postRef);
    if (!postSnap.exists || postSnap.data()?.status === 'deleted') {
      throw new CommunityServiceError('Discussion not found.', 404);
    }

    const postData = postSnap.data()!;
    if (postData.status === 'hidden' && !isModOrAdmin(actor.role) && postData.userId !== actor.uid) {
      throw new CommunityServiceError('Cannot comment on a hidden discussion.', 403);
    }

    postOwnerUid = postData.userId;
    postTitle = postData.title || 'your discussion';

    const currentCount = Math.max(0, Number(postData.commentsCount) || 0);
    const nextCount = currentCount + 1;
    const likesCount = Math.max(0, Number(postData.likesCount) || 0);
    const createdAtMs = toMillis(postData.createdAt) || Date.now();

    tx.set(commentRef, {
      postId,
      userId: actor.uid,
      userName,
      userAvatar,
      authorRole: actor.role,
      content: input.content.trim(),
      photoUrl: input.photoUrl ?? null,
      photoStoragePath: input.photoStoragePath ?? null,
      isSolution: false,
      likesCount: 0,
      status: 'active',
      createdAt: FieldValue.serverTimestamp(),
    });

    tx.update(postRef, {
      commentsCount: nextCount,
      trendingScore: computeTrendingScore({
        createdAtMs,
        lastActivityMs: Date.now(),
        likesCount,
        commentsCount: nextCount,
      }),
      updatedAt: FieldValue.serverTimestamp(),
    });
  });

  await saveSubmissionRecord(actor.uid, 'createComment', fingerprint, commentRef.id, idempotencyKey);

  // Notify post author (skip self-notifications)
  if (postOwnerUid && postOwnerUid !== actor.uid) {
    await createDeterministicNotification({
      id: `notif_comment_${postId}_${commentRef.id}`,
      userId: postOwnerUid,
      title: 'New Community Response',
      body: `${userName} responded to "${postTitle.slice(0, 80)}".`,
      type: 'info',
      link: `/community?post=${encodeURIComponent(postId)}`,
      postId,
      eventType: 'community_comment',
    });
  }

  // Notify recent participants who previously commented on this thread (excluding author and actor)
  try {
    const recentComments = await postRef
      .collection('comments')
      .orderBy('createdAt', 'desc')
      .limit(20)
      .get();
    const participantUids = new Set<string>();
    for (const cDoc of recentComments.docs) {
      const uid = cDoc.data()?.userId;
      if (uid && uid !== actor.uid && uid !== postOwnerUid) {
        participantUids.add(uid);
        if (participantUids.size >= 10) break;
      }
    }
    await Promise.all(
      Array.from(participantUids).map((participantUid) =>
        createDeterministicNotification({
          id: `notif_reply_${postId}_${commentRef.id}_${participantUid}`,
          userId: participantUid,
          title: 'New Activity in Discussion',
          body: `${userName} also replied to "${postTitle.slice(0, 80)}".`,
          type: 'info',
          link: `/community?post=${encodeURIComponent(postId)}`,
          postId,
          eventType: 'community_reply',
        })
      )
    );
  } catch {
    // Non-fatal
  }

  return { id: commentRef.id };
}

/**
 * 11. Edit an authorized comment (comment author or moderator/admin).
 */
export async function updateComment(
  actor: AuthenticatedUser,
  postId: string,
  commentId: string,
  input: {
    content: string;
    photoUrl?: string | null;
    photoStoragePath?: string | null;
  }
) {
  const safety = checkContentSafety(input.content);
  if (!safety.isSafe) {
    throw new CommunityServiceError(
      safety.warningMessage || 'Content violates community guidelines.',
      400
    );
  }

  const db = getDb();
  const commentRef = db
    .collection('forumPosts')
    .doc(postId)
    .collection('comments')
    .doc(commentId);
  const snap = await commentRef.get();

  if (!snap.exists) {
    throw new CommunityServiceError('Comment not found.', 404);
  }

  const data = snap.data()!;
  if (data.userId !== actor.uid && !isModOrAdmin(actor.role)) {
    throw new CommunityServiceError('You are not authorized to edit this comment.', 403);
  }

  if (input.photoStoragePath !== undefined && input.photoStoragePath !== data.photoStoragePath) {
    assertOwnedCommunityPath(actor.uid, input.photoStoragePath, 'comments');
  }

  const updates: Record<string, unknown> = {
    content: input.content.trim(),
    updatedAt: FieldValue.serverTimestamp(),
    editedAt: FieldValue.serverTimestamp(),
  };
  if (input.photoUrl !== undefined) updates.photoUrl = input.photoUrl;
  if (input.photoStoragePath !== undefined) updates.photoStoragePath = input.photoStoragePath;

  await commentRef.update(updates);

  if (
    input.photoStoragePath !== undefined &&
    data.photoStoragePath &&
    data.photoStoragePath !== input.photoStoragePath
  ) {
    await safeDeleteStorageObject(data.photoStoragePath, data.userId, 'comments');
  }

  return { id: commentId, updated: true };
}

/**
 * 12. Transaction-safe comment deletion. Atomically decrements parent commentsCount & cleans up media.
 */
export async function deleteComment(
  actor: AuthenticatedUser,
  postId: string,
  commentId: string
) {
  const db = getDb();
  const postRef = db.collection('forumPosts').doc(postId);
  const commentRef = postRef.collection('comments').doc(commentId);
  let storagePathToDelete: string | null = null;
  let commentOwnerUid = '';

  await db.runTransaction(async (tx) => {
    const [postSnap, commentSnap] = await Promise.all([tx.get(postRef), tx.get(commentRef)]);

    if (!postSnap.exists || !commentSnap.exists) {
      throw new CommunityServiceError('Comment not found.', 404);
    }

    const commentData = commentSnap.data()!;
    if (commentData.userId !== actor.uid && !isModOrAdmin(actor.role)) {
      throw new CommunityServiceError('You are not authorized to delete this comment.', 403);
    }

    storagePathToDelete = commentData.photoStoragePath || null;
    commentOwnerUid = commentData.userId;
    const currentCount = Math.max(0, Number(postSnap.data()?.commentsCount) || 0);
    const nextCount = Math.max(0, currentCount - 1);
    const likesCount = Math.max(0, Number(postSnap.data()?.likesCount) || 0);
    const createdAtMs = toMillis(postSnap.data()?.createdAt) || Date.now();

    const postUpdates: Record<string, unknown> = {
      commentsCount: nextCount,
      trendingScore: computeTrendingScore({
        createdAtMs,
        lastActivityMs: Date.now(),
        likesCount,
        commentsCount: nextCount,
      }),
      updatedAt: FieldValue.serverTimestamp(),
    };

    if (commentData.isSolution === true) {
      postUpdates.isSolved = false;
    }

    tx.delete(commentRef);
    tx.update(postRef, postUpdates);
  });

  await safeDeleteStorageObject(storagePathToDelete, commentOwnerUid, 'comments');
  return { id: commentId, deleted: true };
}

/**
 * 13. Transaction-safe mark/unmark accepted solution + deterministic notification.
 */
export async function markCommentAsSolution(
  actor: AuthenticatedUser,
  postId: string,
  commentId: string,
  isSolution: boolean
) {
  const db = getDb();
  const postRef = db.collection('forumPosts').doc(postId);
  const commentRef = postRef.collection('comments').doc(commentId);
  let commentAuthorUid = '';
  let postTitle = '';

  await db.runTransaction(async (tx) => {
    const [postSnap, commentSnap, existingSolutionsSnap] = await Promise.all([
      tx.get(postRef),
      tx.get(commentRef),
      tx.get(postRef.collection('comments').where('isSolution', '==', true)),
    ]);

    if (!postSnap.exists || postSnap.data()?.status === 'deleted') {
      throw new CommunityServiceError('Discussion not found.', 404);
    }
    if (!commentSnap.exists) {
      throw new CommunityServiceError('Comment not found.', 404);
    }

    const postData = postSnap.data()!;
    const isPostAuthor = postData.userId === actor.uid;
    const isAdmin = actor.role === 'admin';

    if (!isPostAuthor && !isAdmin) {
      throw new CommunityServiceError(
        'Only the question author or an administrator can mark an accepted solution.',
        403
      );
    }

    if (postData.category !== 'question' && !isAdmin) {
      throw new CommunityServiceError(
        'Accepted solutions can only be designated on question posts.',
        400
      );
    }

    commentAuthorUid = commentSnap.data()?.userId || '';
    postTitle = postData.title || 'a question';

    for (const solDoc of existingSolutionsSnap.docs) {
      if (solDoc.id !== commentId) {
        tx.update(solDoc.ref, { isSolution: false });
      }
    }

    tx.update(commentRef, { isSolution });
    tx.update(postRef, {
      isSolved: isSolution,
      updatedAt: FieldValue.serverTimestamp(),
    });
  });

  if (isSolution && commentAuthorUid && commentAuthorUid !== actor.uid) {
    await createDeterministicNotification({
      id: `notif_solution_${postId}_${commentId}`,
      userId: commentAuthorUid,
      title: 'Accepted Solution!',
      body: `Your response on "${postTitle.slice(0, 80)}" was marked as the accepted solution.`,
      type: 'success',
      link: `/community?post=${encodeURIComponent(postId)}`,
      postId,
      eventType: 'community_solution',
    });
  }

  return { postId, commentId, isSolution };
}

/**
 * 14. Transaction-safe report submission with duplicate prevention.
 */
export async function submitForumReport(
  actor: AuthenticatedUser,
  input: {
    targetType: 'post' | 'comment';
    targetId: string;
    postId: string;
    targetTitle?: string | null;
    targetContentSnippet?: string | null;
    reason: 'spam' | 'harassment' | 'misleading' | 'inappropriate' | 'other';
    details?: string | null;
  }
) {
  const db = getDb();
  const reportId = `${actor.uid}_${input.targetType}_${input.targetId}`;
  const reportRef = db.collection('forumReports').doc(reportId);
  const postRef = db.collection('forumPosts').doc(input.postId);
  const targetRef =
    input.targetType === 'post'
      ? postRef
      : postRef.collection('comments').doc(input.targetId);

  await db.runTransaction(async (tx) => {
    const [existingReportSnap, postSnap, targetSnap] = await Promise.all([
      tx.get(reportRef),
      tx.get(postRef),
      input.targetType === 'post' ? Promise.resolve(null) : tx.get(targetRef),
    ]);

    if (!postSnap.exists || postSnap.data()?.status === 'deleted') {
      throw new CommunityServiceError('Reported post not found.', 404);
    }
    if (input.targetType === 'comment' && (!targetSnap || !targetSnap.exists)) {
      throw new CommunityServiceError('Reported comment not found.', 404);
    }

    if (existingReportSnap.exists && existingReportSnap.data()?.status === 'pending') {
      throw new CommunityServiceError(
        'You have already submitted a pending report for this content.',
        409
      );
    }

    tx.set(reportRef, {
      userId: actor.uid,
      userEmail: actor.email || null,
      targetType: input.targetType,
      targetId: input.targetId,
      postId: input.postId,
      targetTitle: input.targetTitle ?? null,
      targetContentSnippet: input.targetContentSnippet ?? null,
      reason: input.reason,
      details: input.details?.trim() || null,
      status: 'pending',
      createdAt: FieldValue.serverTimestamp(),
    });

    if (input.targetType === 'post') {
      const currentFlags = Math.max(0, Number(postSnap.data()?.flagCount) || 0);
      tx.update(postRef, {
        flagCount: currentFlags + 1,
      });
    }
  });

  return { id: reportId };
}

/**
 * 15. List pending reports for moderators/admins.
 */
export async function listPendingReports(actor: AuthenticatedUser) {
  if (!isModOrAdmin(actor.role)) {
    throw new CommunityServiceError('Only moderators or administrators can view reports.', 403);
  }

  const db = getDb();
  const snap = await db
    .collection('forumReports')
    .where('status', '==', 'pending')
    .limit(50)
    .get();

  const reports = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  reports.sort((a: any, b: any) => toMillis(b.createdAt) - toMillis(a.createdAt));

  return reports;
}

/**
 * 16. Transaction-safe report processing + optional atomic content moderation + reporter notification.
 */
export async function processForumReport(
  actor: AuthenticatedUser,
  reportId: string,
  input: {
    status: 'reviewed' | 'dismissed' | 'actioned';
    moderationAction?: 'none' | 'hide' | 'delete';
  }
) {
  if (!isModOrAdmin(actor.role)) {
    throw new CommunityServiceError('Only moderators or administrators can process reports.', 403);
  }

  const db = getDb();
  const reportRef = db.collection('forumReports').doc(reportId);
  let reporterUid = '';
  let postId = '';

  await db.runTransaction(async (tx) => {
    const reportSnap = await tx.get(reportRef);
    if (!reportSnap.exists) {
      throw new CommunityServiceError('Report not found.', 404);
    }

    const reportData = reportSnap.data()!;
    reporterUid = reportData.userId || '';
    postId = reportData.postId || '';
    const action = input.moderationAction || 'none';

    if (action === 'hide' && reportData.postId) {
      if (reportData.targetType === 'post') {
        const postRef = db.collection('forumPosts').doc(reportData.postId);
        const postSnap = await tx.get(postRef);
        if (postSnap.exists) {
          tx.update(postRef, {
            status: 'hidden',
            updatedAt: FieldValue.serverTimestamp(),
          });
        }
      } else if (reportData.targetType === 'comment' && reportData.targetId) {
        const commentRef = db
          .collection('forumPosts')
          .doc(reportData.postId)
          .collection('comments')
          .doc(reportData.targetId);
        const commentSnap = await tx.get(commentRef);
        if (commentSnap.exists) {
          tx.update(commentRef, { status: 'hidden' });
        }
      }
    } else if (action === 'delete' && reportData.postId) {
      if (reportData.targetType === 'post') {
        const postRef = db.collection('forumPosts').doc(reportData.postId);
        const postSnap = await tx.get(postRef);
        if (postSnap.exists) {
          tx.update(postRef, {
            status: 'deleted',
            isPinned: false,
            deletedAt: FieldValue.serverTimestamp(),
            deletedBy: actor.uid,
            searchTokens: [],
          });
        }
      } else if (reportData.targetType === 'comment' && reportData.targetId) {
        const postRef = db.collection('forumPosts').doc(reportData.postId);
        const commentRef = postRef.collection('comments').doc(reportData.targetId);
        const [postSnap, commentSnap] = await Promise.all([tx.get(postRef), tx.get(commentRef)]);
        if (commentSnap.exists) {
          tx.delete(commentRef);
          if (postSnap.exists) {
            const currentCount = Math.max(0, Number(postSnap.data()?.commentsCount) || 0);
            tx.update(postRef, {
              commentsCount: Math.max(0, currentCount - 1),
              updatedAt: FieldValue.serverTimestamp(),
            });
          }
        }
      }
    }

    tx.update(reportRef, {
      status: input.status,
      moderationAction: action,
      reviewedBy: actor.uid,
      reviewedAt: FieldValue.serverTimestamp(),
    });
  });

  if (reporterUid && reporterUid !== actor.uid && (input.status === 'actioned' || input.status === 'reviewed')) {
    await createDeterministicNotification({
      id: `notif_report_${reportId}_${input.status}`,
      userId: reporterUid,
      title: 'Moderation Report Update',
      body: 'Thank you for helping keep Folicue safe. A moderator has reviewed and acted on your report.',
      type: 'info',
      link: '/community',
      postId,
      eventType: 'community_report_actioned',
    });
  }

  return { id: reportId, status: input.status };
}

/**
 * 17. Paginated Community Tips feed with category, curated filter, search, and userVote.
 */
export async function listCommunityTips(
  actor: AuthenticatedUser | null,
  options: {
    category?: string;
    curatedOnly?: boolean;
    q?: string;
    limit?: number;
    cursor?: string;
  } = {}
) {
  const db = getDb();
  const pageSize = Math.min(50, Math.max(1, Number(options.limit) || 20));
  const category = options.category && options.category !== 'All' ? options.category : null;
  const curatedOnly = Boolean(options.curatedOnly);
  const rawQuery = (options.q || '').trim();
  const cursorUid = actor?.uid || 'anonymous';
  const cursorOp: CommunityCursorOp = rawQuery ? 'tips_search' : 'tips';
  const cursorContextHash = buildCursorContextHash({
    category: category || 'All',
    curatedOnly,
    q: rawQuery.toLowerCase(),
  });
  const parsedCursor = decodeCommunityCursor(options.cursor, {
    uid: cursorUid,
    op: cursorOp,
    contextHash: cursorContextHash,
  });

  let query: FirebaseFirestore.Query = db.collection('communityTips');

  if (curatedOnly) {
    query = query.where('isCurated', '==', true);
  }
  if (category) {
    query = query.where('plantCategory', '==', category);
  }

  if (rawQuery) {
    const { tokens, primaryToken } = parseSearchQuery(rawQuery);
    if (!primaryToken) {
      return { tips: [], nextCursor: null, hasMore: false };
    }
    query = query.where('searchTokens', 'array-contains', primaryToken).orderBy('createdAt', 'desc');
    if (parsedCursor) {
      const cursorSnap = await db.collection('communityTips').doc(parsedCursor.id).get();
      if (cursorSnap.exists) {
        query = query.startAfter(cursorSnap);
      } else {
        query = query.startAfter(Timestamp.fromMillis(parsedCursor.createdAtMs));
      }
    }
    const candidateLimit = Math.min(100, pageSize * 3);
    const snap = await query.limit(candidateLimit).get();
    const matched = snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter((t: any) =>
        matchesAllQueryTokens([t.title, t.tip, t.plantCategory, t.userName], tokens)
      );
    const pageItems = matched.slice(0, pageSize);
    const lastDoc = snap.docs[snap.docs.length - 1];
    const hasMore = snap.docs.length === candidateLimit || matched.length > pageSize;
    const nextCursor =
      hasMore && lastDoc
        ? encodeCommunityCursor({
            id: lastDoc.id,
            sortVal: toMillis(lastDoc.data().createdAt),
            createdAtMs: toMillis(lastDoc.data().createdAt),
            uid: cursorUid,
            op: cursorOp,
            contextHash: cursorContextHash,
          })
        : null;
    const voteMap = await getTipVoteMap(actor?.uid, pageItems.map((t: any) => t.id));
    return {
      tips: pageItems.map((t: any) => ({ ...t, userVote: voteMap.get(t.id) ?? null })),
      nextCursor,
      hasMore,
    };
  }

  query = query.orderBy('createdAt', 'desc');
  if (parsedCursor) {
    const cursorSnap = await db.collection('communityTips').doc(parsedCursor.id).get();
    if (cursorSnap.exists) {
      query = query.startAfter(cursorSnap);
    } else {
      query = query.startAfter(Timestamp.fromMillis(parsedCursor.createdAtMs));
    }
  }

  const snap = await query.limit(pageSize + 1).get();
  const hasMore = snap.docs.length > pageSize;
  const pageDocs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
  const tips = pageDocs.map((d) => ({ id: d.id, ...d.data() }));
  const lastDoc = pageDocs[pageDocs.length - 1];
  const nextCursor =
    hasMore && lastDoc
      ? encodeCommunityCursor({
          id: lastDoc.id,
          sortVal: toMillis(lastDoc.data().createdAt),
          createdAtMs: toMillis(lastDoc.data().createdAt),
          uid: cursorUid,
          op: cursorOp,
          contextHash: cursorContextHash,
        })
      : null;

  const voteMap = await getTipVoteMap(actor?.uid, tips.map((t: any) => t.id));
  return {
    tips: tips.map((t: any) => ({ ...t, userVote: voteMap.get(t.id) ?? null })),
    nextCursor,
    hasMore,
  };
}

async function getTipVoteMap(uid: string | undefined, tipIds: string[]): Promise<Map<string, 'up' | 'down'>> {
  const map = new Map<string, 'up' | 'down'>();
  if (!uid || tipIds.length === 0) return map;
  const db = getDb();
  const refs = Array.from(new Set(tipIds.filter(Boolean))).map((id) =>
    db.collection('tipVotes').doc(`${uid}_${id}`)
  );
  try {
    const snaps = await db.getAll(...refs);
    snaps.forEach((s) => {
      if (s.exists) {
        const d = s.data();
        if (d?.tipId && (d.vote === 'up' || d.vote === 'down')) {
          map.set(d.tipId, d.vote);
        }
      }
    });
  } catch {
    // Non-fatal
  }
  return map;
}

export async function getCommunityTipById(actor: AuthenticatedUser | null, tipId: string) {
  const db = getDb();
  const snap = await db.collection('communityTips').doc(tipId).get();
  if (!snap.exists) {
    throw new CommunityServiceError('Community tip not found.', 404);
  }
  const voteMap = await getTipVoteMap(actor?.uid, [snap.id]);
  return { id: snap.id, ...snap.data(), userVote: voteMap.get(snap.id) ?? null };
}

/**
 * 18. Create a community tip with searchTokens.
 */
export async function createCommunityTip(
  actor: AuthenticatedUser,
  input: {
    title?: string;
    tip: string;
    plantCategory?: string;
    photoUrl?: string | null;
    photoStoragePath?: string | null;
  },
  idempotencyKey?: string
) {
  const fingerprint = `${input.title || ''}|${input.tip.trim()}`;
  const duplicateId = await checkAndRecordSubmission(actor.uid, 'createTip', fingerprint, idempotencyKey);
  if (duplicateId) {
    return { id: duplicateId, deduplicated: true };
  }

  assertOwnedCommunityPath(actor.uid, input.photoStoragePath, 'tips');

  const safety = checkContentSafety(input.tip, input.title || '');
  if (!safety.isSafe) {
    throw new CommunityServiceError(
      safety.warningMessage || 'Tip violates community guidelines.',
      400
    );
  }

  const db = getDb();
  const { userName } = await resolveAuthorDisplay(actor);
  const title = input.title?.trim() || 'Gardening Wisdom';
  const tipText = input.tip.trim();
  const plantCategory = input.plantCategory?.trim() || 'General';
  const tipRef = db.collection('communityTips').doc();

  await tipRef.set({
    userId: actor.uid,
    userName,
    plantCategory,
    title,
    tip: tipText,
    photoUrl: input.photoUrl ?? null,
    photoStoragePath: input.photoStoragePath ?? null,
    searchTokens: buildSearchTokens([title, tipText, plantCategory, userName], 40),
    isCurated: false,
    upvotes: 0,
    downvotes: 0,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });

  await saveSubmissionRecord(actor.uid, 'createTip', fingerprint, tipRef.id, idempotencyKey);
  return { id: tipRef.id };
}

/**
 * 19. Edit an authorized community tip (owner or moderator/admin).
 */
export async function updateCommunityTip(
  actor: AuthenticatedUser,
  tipId: string,
  input: {
    title?: string;
    tip?: string;
    plantCategory?: string;
    photoUrl?: string | null;
    photoStoragePath?: string | null;
  }
) {
  const db = getDb();
  const tipRef = db.collection('communityTips').doc(tipId);
  const snap = await tipRef.get();

  if (!snap.exists) {
    throw new CommunityServiceError('Community tip not found.', 404);
  }

  const data = snap.data()!;
  if (data.userId !== actor.uid && !isModOrAdmin(actor.role)) {
    throw new CommunityServiceError('You are not authorized to edit this tip.', 403);
  }

  if (input.photoStoragePath !== undefined && input.photoStoragePath !== data.photoStoragePath) {
    assertOwnedCommunityPath(actor.uid, input.photoStoragePath, 'tips');
  }

  const nextTitle = input.title !== undefined ? input.title.trim() : data.title;
  const nextTip = input.tip !== undefined ? input.tip.trim() : data.tip;
  const nextCategory = input.plantCategory !== undefined ? input.plantCategory.trim() : data.plantCategory;

  const safety = checkContentSafety(nextTip, nextTitle || '');
  if (!safety.isSafe) {
    throw new CommunityServiceError(
      safety.warningMessage || 'Tip violates community guidelines.',
      400
    );
  }

  const updates: Record<string, unknown> = {
    updatedAt: FieldValue.serverTimestamp(),
    editedAt: FieldValue.serverTimestamp(),
    searchTokens: buildSearchTokens([nextTitle, nextTip, nextCategory, data.userName], 40),
  };
  if (input.title !== undefined) updates.title = nextTitle;
  if (input.tip !== undefined) updates.tip = nextTip;
  if (input.plantCategory !== undefined) updates.plantCategory = nextCategory;
  if (input.photoUrl !== undefined) updates.photoUrl = input.photoUrl;
  if (input.photoStoragePath !== undefined) updates.photoStoragePath = input.photoStoragePath;

  await tipRef.update(updates);

  if (
    input.photoStoragePath !== undefined &&
    data.photoStoragePath &&
    data.photoStoragePath !== input.photoStoragePath
  ) {
    await safeDeleteStorageObject(data.photoStoragePath, data.userId, 'tips');
  }

  return { id: tipId, updated: true };
}

/**
 * 20. Transaction-safe tip voting with one vote per user (`tipVotes/${uid}_${tipId}`).
 */
export async function toggleTipVote(
  actor: AuthenticatedUser,
  tipId: string,
  type: 'up' | 'down'
) {
  const db = getDb();
  const tipRef = db.collection('communityTips').doc(tipId);
  const voteRef = db.collection('tipVotes').doc(`${actor.uid}_${tipId}`);

  return await db.runTransaction(async (tx) => {
    const [tipSnap, voteSnap] = await Promise.all([tx.get(tipRef), tx.get(voteRef)]);

    if (!tipSnap.exists) {
      throw new CommunityServiceError('Community tip not found.', 404);
    }

    const tipData = tipSnap.data()!;
    let upvotes = Math.max(0, Number(tipData.upvotes) || 0);
    let downvotes = Math.max(0, Number(tipData.downvotes) || 0);
    const existingVote = voteSnap.exists ? (voteSnap.data()?.vote as 'up' | 'down' | undefined) : undefined;

    let nextVote: 'up' | 'down' | null = type;

    if (existingVote === type) {
      nextVote = null;
      if (type === 'up') upvotes = Math.max(0, upvotes - 1);
      else downvotes = Math.max(0, downvotes - 1);
      tx.delete(voteRef);
    } else if (existingVote && existingVote !== type) {
      if (existingVote === 'up') {
        upvotes = Math.max(0, upvotes - 1);
        downvotes += 1;
      } else {
        downvotes = Math.max(0, downvotes - 1);
        upvotes += 1;
      }
      tx.set(voteRef, {
        userId: actor.uid,
        tipId,
        vote: type,
        updatedAt: FieldValue.serverTimestamp(),
      });
    } else {
      if (type === 'up') upvotes += 1;
      else downvotes += 1;
      tx.set(voteRef, {
        userId: actor.uid,
        tipId,
        vote: type,
        updatedAt: FieldValue.serverTimestamp(),
      });
    }

    tx.update(tipRef, { upvotes, downvotes });

    return {
      tipId,
      userVote: nextVote,
      upvotes,
      downvotes,
    };
  });
}

/**
 * 21. Delete an eligible community tip (owner or moderator/admin) + Storage cleanup.
 */
export async function deleteCommunityTip(actor: AuthenticatedUser, tipId: string) {
  const db = getDb();
  const tipRef = db.collection('communityTips').doc(tipId);
  const snap = await tipRef.get();

  if (!snap.exists) {
    throw new CommunityServiceError('Community tip not found.', 404);
  }

  const data = snap.data()!;
  if (data.userId !== actor.uid && !isModOrAdmin(actor.role)) {
    throw new CommunityServiceError('You are not authorized to delete this tip.', 403);
  }

  await tipRef.delete();
  await safeDeleteStorageObject(data.photoStoragePath, data.userId, 'tips');
  return { id: tipId, deleted: true };
}

/**
 * 22. Curate or uncurate a community tip (Moderator/Admin only).
 */
export async function curateCommunityTip(
  actor: AuthenticatedUser,
  tipId: string,
  isCurated: boolean
) {
  if (!isModOrAdmin(actor.role)) {
    throw new CommunityServiceError('Only moderators or administrators can curate tips.', 403);
  }

  const db = getDb();
  const tipRef = db.collection('communityTips').doc(tipId);
  const snap = await tipRef.get();

  if (!snap.exists) {
    throw new CommunityServiceError('Community tip not found.', 404);
  }

  await tipRef.update({
    isCurated,
    curatedBy: actor.uid,
    curatedAt: FieldValue.serverTimestamp(),
  });

  return { id: tipId, isCurated };
}
