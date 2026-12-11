import { FieldValue } from 'firebase-admin/firestore';
import { firebaseAdmin } from '../services/firebase-admin';
import { checkContentSafety } from '../utils/moderation';
import type { CommunityRole } from '../types/forum';
import type { AuthenticatedUser } from './authMiddleware';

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
    // Non-fatal; fallback to Auth record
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
  const db = getDb();

  let targetUser;
  try {
    targetUser = await authAdmin.getUser(targetUid);
  } catch {
    throw new CommunityServiceError('Target user not found.', 404);
  }

  const existingClaims = targetUser.customClaims || {};
  await authAdmin.setCustomUserClaims(targetUid, {
    ...existingClaims,
    role,
    admin: role === 'admin',
    moderator: role === 'moderator' || role === 'admin',
  });

  await db.collection('userRoles').doc(targetUid).set({
    uid: targetUid,
    role,
    updatedBy: actor.uid,
    updatedAt: FieldValue.serverTimestamp(),
  });

  return { uid: targetUid, role };
}

/**
 * 2. Create a new discussion post.
 */
export async function createForumPost(
  actor: AuthenticatedUser,
  input: {
    title: string;
    content: string;
    category: 'question' | 'showcase' | 'tip' | 'discussion' | 'identification';
    photoUrl?: string | null;
    plantTag?: string | null;
  }
) {
  const safety = checkContentSafety(input.content, input.title);
  if (!safety.isSafe) {
    throw new CommunityServiceError(
      safety.warningMessage || 'Content violates community guidelines.',
      400
    );
  }

  const db = getDb();
  const { userName, userAvatar } = await resolveAuthorDisplay(actor);

  const postRef = db.collection('forumPosts').doc();
  await postRef.set({
    userId: actor.uid,
    userName,
    userAvatar,
    authorRole: actor.role,
    title: input.title.trim(),
    content: input.content.trim(),
    category: input.category,
    photoUrl: input.photoUrl ?? null,
    plantTag: input.plantTag?.trim() || null,
    likesCount: 0,
    commentsCount: 0,
    isPinned: false,
    isSolved: false,
    status: 'active',
    flagCount: 0,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });

  return { id: postRef.id };
}

/**
 * 3. Edit an authorized discussion post (author or moderator/admin).
 */
export async function updateForumPost(
  actor: AuthenticatedUser,
  postId: string,
  input: {
    title?: string;
    content?: string;
    category?: 'question' | 'showcase' | 'tip' | 'discussion' | 'identification';
    photoUrl?: string | null;
    plantTag?: string | null;
  }
) {
  const db = getDb();
  const postRef = db.collection('forumPosts').doc(postId);
  const snap = await postRef.get();

  if (!snap.exists) {
    throw new CommunityServiceError('Discussion not found.', 404);
  }

  const data = snap.data()!;
  if (data.userId !== actor.uid && !isModOrAdmin(actor.role)) {
    throw new CommunityServiceError('You are not authorized to edit this discussion.', 403);
  }

  const nextTitle = input.title !== undefined ? input.title.trim() : data.title;
  const nextContent = input.content !== undefined ? input.content.trim() : data.content;
  const safety = checkContentSafety(nextContent, nextTitle);
  if (!safety.isSafe) {
    throw new CommunityServiceError(
      safety.warningMessage || 'Content violates community guidelines.',
      400
    );
  }

  const updates: Record<string, unknown> = {
    updatedAt: FieldValue.serverTimestamp(),
  };
  if (input.title !== undefined) updates.title = nextTitle;
  if (input.content !== undefined) updates.content = nextContent;
  if (input.category !== undefined) updates.category = input.category;
  if (input.photoUrl !== undefined) updates.photoUrl = input.photoUrl;
  if (input.plantTag !== undefined) updates.plantTag = input.plantTag?.trim() || null;

  await postRef.update(updates);
  return { id: postId, updated: true };
}

/**
 * 4. Delete an authorized discussion post (author or moderator/admin).
 */
export async function deleteForumPost(actor: AuthenticatedUser, postId: string) {
  const db = getDb();
  const postRef = db.collection('forumPosts').doc(postId);
  const snap = await postRef.get();

  if (!snap.exists) {
    throw new CommunityServiceError('Discussion not found.', 404);
  }

  const data = snap.data()!;
  if (data.userId !== actor.uid && !isModOrAdmin(actor.role)) {
    throw new CommunityServiceError('You are not authorized to delete this discussion.', 403);
  }

  // Delete comments subcollection in batches, then delete post
  const commentsSnap = await postRef.collection('comments').get();
  const batch = db.batch();
  commentsSnap.docs.forEach((doc) => batch.delete(doc.ref));
  batch.delete(postRef);
  await batch.commit();

  return { id: postId, deleted: true };
}

/**
 * 5. Transaction-safe toggle post like using deterministic ID `${uid}_${postId}`.
 */
export async function togglePostLike(actor: AuthenticatedUser, postId: string) {
  const db = getDb();
  const postRef = db.collection('forumPosts').doc(postId);
  const likeId = `${actor.uid}_${postId}`;
  const likeRef = db.collection('forumLikes').doc(likeId);

  return await db.runTransaction(async (tx) => {
    const [postSnap, likeSnap] = await Promise.all([tx.get(postRef), tx.get(likeRef)]);

    if (!postSnap.exists) {
      throw new CommunityServiceError('Discussion not found.', 404);
    }

    const postData = postSnap.data()!;
    if (postData.status === 'hidden' && !isModOrAdmin(actor.role) && postData.userId !== actor.uid) {
      throw new CommunityServiceError('Discussion is not available.', 404);
    }

    const currentLikes = Math.max(0, Number(postData.likesCount) || 0);

    if (likeSnap.exists) {
      const nextLikes = Math.max(0, currentLikes - 1);
      tx.delete(likeRef);
      tx.update(postRef, { likesCount: nextLikes });
      return { liked: false, likesCount: nextLikes };
    } else {
      const nextLikes = currentLikes + 1;
      tx.set(likeRef, {
        userId: actor.uid,
        targetId: postId,
        targetType: 'post',
        createdAt: FieldValue.serverTimestamp(),
      });
      tx.update(postRef, { likesCount: nextLikes });
      return { liked: true, likesCount: nextLikes };
    }
  });
}

/**
 * 6. Pin/unpin a discussion post (Moderator/Admin only).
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
  if (!snap.exists) {
    throw new CommunityServiceError('Discussion not found.', 404);
  }

  await postRef.update({
    isPinned,
    updatedAt: FieldValue.serverTimestamp(),
  });

  return { id: postId, isPinned };
}

/**
 * 7. Hide/restore a discussion post (Moderator/Admin only).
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
  if (!snap.exists) {
    throw new CommunityServiceError('Discussion not found.', 404);
  }

  await postRef.update({
    status,
    updatedAt: FieldValue.serverTimestamp(),
  });

  return { id: postId, status };
}

/**
 * 8. Transaction-safe comment creation. Atomically increments parent commentsCount.
 */
export async function createComment(
  actor: AuthenticatedUser,
  postId: string,
  input: {
    content: string;
    photoUrl?: string | null;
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
  const { userName, userAvatar } = await resolveAuthorDisplay(actor);
  const postRef = db.collection('forumPosts').doc(postId);
  const commentRef = postRef.collection('comments').doc();

  await db.runTransaction(async (tx) => {
    const postSnap = await tx.get(postRef);
    if (!postSnap.exists) {
      throw new CommunityServiceError('Discussion not found.', 404);
    }

    const postData = postSnap.data()!;
    if (postData.status === 'hidden' && !isModOrAdmin(actor.role) && postData.userId !== actor.uid) {
      throw new CommunityServiceError('Cannot comment on a hidden discussion.', 403);
    }

    const currentCount = Math.max(0, Number(postData.commentsCount) || 0);

    tx.set(commentRef, {
      postId,
      userId: actor.uid,
      userName,
      userAvatar,
      authorRole: actor.role,
      content: input.content.trim(),
      photoUrl: input.photoUrl ?? null,
      isSolution: false,
      likesCount: 0,
      status: 'active',
      createdAt: FieldValue.serverTimestamp(),
    });

    tx.update(postRef, {
      commentsCount: currentCount + 1,
      updatedAt: FieldValue.serverTimestamp(),
    });
  });

  return { id: commentRef.id };
}

/**
 * 9. Transaction-safe comment deletion. Atomically decrements parent commentsCount.
 */
export async function deleteComment(
  actor: AuthenticatedUser,
  postId: string,
  commentId: string
) {
  const db = getDb();
  const postRef = db.collection('forumPosts').doc(postId);
  const commentRef = postRef.collection('comments').doc(commentId);

  await db.runTransaction(async (tx) => {
    const [postSnap, commentSnap] = await Promise.all([tx.get(postRef), tx.get(commentRef)]);

    if (!postSnap.exists || !commentSnap.exists) {
      throw new CommunityServiceError('Comment not found.', 404);
    }

    const commentData = commentSnap.data()!;
    if (commentData.userId !== actor.uid && !isModOrAdmin(actor.role)) {
      throw new CommunityServiceError('You are not authorized to delete this comment.', 403);
    }

    const currentCount = Math.max(0, Number(postSnap.data()?.commentsCount) || 0);
    const postUpdates: Record<string, unknown> = {
      commentsCount: Math.max(0, currentCount - 1),
      updatedAt: FieldValue.serverTimestamp(),
    };

    if (commentData.isSolution === true) {
      postUpdates.isSolved = false;
    }

    tx.delete(commentRef);
    tx.update(postRef, postUpdates);
  });

  return { id: commentId, deleted: true };
}

/**
 * 10. Transaction-safe mark/unmark accepted solution.
 * Only the question post author or an administrator may perform this action.
 * Enforces at most one accepted solution per question post.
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

  await db.runTransaction(async (tx) => {
    const [postSnap, commentSnap, existingSolutionsSnap] = await Promise.all([
      tx.get(postRef),
      tx.get(commentRef),
      tx.get(postRef.collection('comments').where('isSolution', '==', true)),
    ]);

    if (!postSnap.exists) {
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

    // Clear any previously accepted solution(s) to guarantee uniqueness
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

  return { postId, commentId, isSolution };
}

/**
 * 11. Transaction-safe report submission with duplicate prevention.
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

    if (!postSnap.exists) {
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
 * 12. List pending reports for moderators/admins.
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
  reports.sort((a: any, b: any) => {
    const tA = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
    const tB = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
    return tB - tA;
  });

  return reports;
}

/**
 * 13. Transaction-safe report processing + optional atomic content moderation.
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

  await db.runTransaction(async (tx) => {
    const reportSnap = await tx.get(reportRef);
    if (!reportSnap.exists) {
      throw new CommunityServiceError('Report not found.', 404);
    }

    const reportData = reportSnap.data()!;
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
          tx.delete(postRef);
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
      reviewedBy: actor.uid,
      reviewedAt: FieldValue.serverTimestamp(),
    });
  });

  return { id: reportId, status: input.status };
}

/**
 * 14. Create a community tip.
 */
export async function createCommunityTip(
  actor: AuthenticatedUser,
  input: {
    title?: string;
    tip: string;
    plantCategory?: string;
  }
) {
  const safety = checkContentSafety(input.tip, input.title || '');
  if (!safety.isSafe) {
    throw new CommunityServiceError(
      safety.warningMessage || 'Tip violates community guidelines.',
      400
    );
  }

  const db = getDb();
  const { userName } = await resolveAuthorDisplay(actor);
  const tipRef = db.collection('communityTips').doc();

  await tipRef.set({
    userId: actor.uid,
    userName,
    plantCategory: input.plantCategory?.trim() || 'General',
    title: input.title?.trim() || 'Gardening Wisdom',
    tip: input.tip.trim(),
    isCurated: false,
    upvotes: 0,
    downvotes: 0,
    createdAt: FieldValue.serverTimestamp(),
  });

  return { id: tipRef.id };
}

/**
 * 15. Transaction-safe tip voting with one vote per user (`tipVotes/${uid}_${tipId}`).
 * Supports: upvote, switch up <-> down, and toggle off when clicking same vote again.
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
      // Remove existing vote
      nextVote = null;
      if (type === 'up') upvotes = Math.max(0, upvotes - 1);
      else downvotes = Math.max(0, downvotes - 1);
      tx.delete(voteRef);
    } else if (existingVote && existingVote !== type) {
      // Switch vote type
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
      // Fresh vote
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
 * 16. Delete an eligible community tip (owner or moderator/admin).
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
  return { id: tipId, deleted: true };
}

/**
 * 17. Curate or uncurate a community tip (Moderator/Admin only).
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
