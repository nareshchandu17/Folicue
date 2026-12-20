import express from 'express';
import { ZodError } from 'zod';
import {
  authenticateUser,
  requireRole,
  requireVerifiedEmail,
} from './authMiddleware';
import { rateLimitMutation } from './rateLimiter';
import {
  AssignRoleSchema,
  CreateCommentSchema,
  CreatePostSchema,
  CreateReportSchema,
  CreateTipSchema,
  CurateTipSchema,
  MarkSolutionSchema,
  PinPostSchema,
  PostVisibilitySchema,
  ProcessReportSchema,
  TipVoteSchema,
  UpdateCommentSchema,
  UpdatePostSchema,
  UpdateTipSchema,
} from './communitySchemas';
import {
  assignCommunityRole,
  CommunityServiceError,
  createComment,
  createCommunityTip,
  createForumPost,
  curateCommunityTip,
  deleteComment,
  deleteCommunityTip,
  deleteForumPost,
  getCommunityTipById,
  getForumPostById,
  listCommunityTips,
  listPendingReports,
  listPostComments,
  listForumPosts,
  markCommentAsSolution,
  processForumReport,
  setPostPinned,
  setPostVisibility,
  submitForumReport,
  togglePostLike,
  toggleTipVote,
  updateComment,
  updateCommunityTip,
  updateForumPost,
} from './communityService';

export const communityRouter = express.Router();

const readLimiter = rateLimitMutation({ scope: 'community_read', maxRequests: 60, windowMs: 60_000, keyType: 'user' });
const searchLimiter = rateLimitMutation({
  scope: 'community_search',
  maxRequests: 25,
  windowMs: 60_000,
  keyType: 'user',
  skip: (req) => !(typeof req.query.q === 'string' && req.query.q.trim().length > 0),
});
const writeLimiter = rateLimitMutation({ scope: 'community_write', maxRequests: 30, windowMs: 60_000, keyType: 'user' });
const postCreateLimiter = rateLimitMutation({ scope: 'community_post_create', maxRequests: 5, windowMs: 600_000, keyType: 'user' });
const commentCreateLimiter = rateLimitMutation({ scope: 'community_comment_create', maxRequests: 15, windowMs: 600_000, keyType: 'user' });
const reportLimiter = rateLimitMutation({ scope: 'community_report', maxRequests: 10, windowMs: 600_000, keyType: 'user' });

function handleRouteError(res: express.Response, err: unknown) {
  if (err instanceof ZodError) {
    const firstIssue = err.issues[0];
    return res.status(400).json({
      error: firstIssue?.message || 'Invalid request payload.',
    });
  }
  if (err instanceof CommunityServiceError) {
    return res.status(err.statusCode).json({ error: err.message });
  }
  console.error('Community route error:', err);
  return res.status(500).json({ error: 'An unexpected error occurred while processing the community request.' });
}

// Authoritative current-user role endpoint
communityRouter.get('/me', authenticateUser, (req, res) => {
  return res.json({
    uid: req.user!.uid,
    email: req.user!.email,
    emailVerified: req.user!.emailVerified,
    role: req.user!.role,
  });
});

// Admin-only role provisioning / revocation
communityRouter.post(
  '/roles',
  authenticateUser,
  requireVerifiedEmail,
  requireRole('admin'),
  writeLimiter,
  async (req, res) => {
    try {
      const parsed = AssignRoleSchema.parse(req.body);
      const result = await assignCommunityRole(req.user!, parsed.targetUid, parsed.role);
      return res.json(result);
    } catch (err) {
      return handleRouteError(res, err);
    }
  }
);

// --- Forum Posts ---

communityRouter.get(
  '/posts',
  authenticateUser,
  readLimiter,
  searchLimiter,
  async (req, res) => {
    try {
      const sort = (req.query.sort as any) || 'trending';
      const category = (req.query.category as string) || 'all';
      const q = (req.query.q as string) || '';
      const limit = req.query.limit ? Number(req.query.limit) : 20;
      const cursor = (req.query.cursor as string) || undefined;
      const result = await listForumPosts(req.user!, { sort, category, q, limit, cursor });
      return res.json(result);
    } catch (err) {
      return handleRouteError(res, err);
    }
  }
);

communityRouter.get(
  '/posts/:postId',
  authenticateUser,
  readLimiter,
  async (req, res) => {
    try {
      const post = await getForumPostById(req.user!, String(req.params.postId));
      return res.json({ post });
    } catch (err) {
      return handleRouteError(res, err);
    }
  }
);

communityRouter.post(
  '/posts',
  authenticateUser,
  requireVerifiedEmail,
  postCreateLimiter,
  async (req, res) => {
    try {
      const parsed = CreatePostSchema.parse(req.body);
      const idemKey = req.header('Idempotency-Key') || undefined;
      const result = await createForumPost(req.user!, parsed, idemKey);
      return res.status(201).json(result);
    } catch (err) {
      return handleRouteError(res, err);
    }
  }
);

communityRouter.patch(
  '/posts/:postId',
  authenticateUser,
  requireVerifiedEmail,
  writeLimiter,
  async (req, res) => {
    try {
      const parsed = UpdatePostSchema.parse(req.body);
      const result = await updateForumPost(req.user!, String(req.params.postId), parsed);
      return res.json(result);
    } catch (err) {
      return handleRouteError(res, err);
    }
  }
);

communityRouter.delete(
  '/posts/:postId',
  authenticateUser,
  requireVerifiedEmail,
  writeLimiter,
  async (req, res) => {
    try {
      const result = await deleteForumPost(req.user!, String(req.params.postId));
      return res.json(result);
    } catch (err) {
      return handleRouteError(res, err);
    }
  }
);

communityRouter.post(
  '/posts/:postId/like',
  authenticateUser,
  requireVerifiedEmail,
  writeLimiter,
  async (req, res) => {
    try {
      const result = await togglePostLike(req.user!, String(req.params.postId));
      return res.json(result);
    } catch (err) {
      return handleRouteError(res, err);
    }
  }
);

communityRouter.post(
  '/posts/:postId/pin',
  authenticateUser,
  requireVerifiedEmail,
  requireRole('moderator', 'admin'),
  writeLimiter,
  async (req, res) => {
    try {
      const parsed = PinPostSchema.parse(req.body);
      const result = await setPostPinned(req.user!, String(req.params.postId), parsed.isPinned);
      return res.json(result);
    } catch (err) {
      return handleRouteError(res, err);
    }
  }
);

communityRouter.post(
  '/posts/:postId/visibility',
  authenticateUser,
  requireVerifiedEmail,
  requireRole('moderator', 'admin'),
  writeLimiter,
  async (req, res) => {
    try {
      const parsed = PostVisibilitySchema.parse(req.body);
      const result = await setPostVisibility(req.user!, String(req.params.postId), parsed.status);
      return res.json(result);
    } catch (err) {
      return handleRouteError(res, err);
    }
  }
);

// --- Comments ---

communityRouter.get(
  '/posts/:postId/comments',
  authenticateUser,
  readLimiter,
  async (req, res) => {
    try {
      const limit = req.query.limit ? Number(req.query.limit) : 20;
      const cursor = (req.query.cursor as string) || undefined;
      const result = await listPostComments(req.user!, String(req.params.postId), { limit, cursor });
      return res.json(result);
    } catch (err) {
      return handleRouteError(res, err);
    }
  }
);

communityRouter.post(
  '/posts/:postId/comments',
  authenticateUser,
  requireVerifiedEmail,
  commentCreateLimiter,
  async (req, res) => {
    try {
      const parsed = CreateCommentSchema.parse(req.body);
      const idemKey = req.header('Idempotency-Key') || undefined;
      const result = await createComment(req.user!, String(req.params.postId), parsed, idemKey);
      return res.status(201).json(result);
    } catch (err) {
      return handleRouteError(res, err);
    }
  }
);

communityRouter.patch(
  '/posts/:postId/comments/:commentId',
  authenticateUser,
  requireVerifiedEmail,
  writeLimiter,
  async (req, res) => {
    try {
      const parsed = UpdateCommentSchema.parse(req.body);
      const result = await updateComment(
        req.user!,
        String(req.params.postId),
        String(req.params.commentId),
        parsed
      );
      return res.json(result);
    } catch (err) {
      return handleRouteError(res, err);
    }
  }
);

communityRouter.delete(
  '/posts/:postId/comments/:commentId',
  authenticateUser,
  requireVerifiedEmail,
  writeLimiter,
  async (req, res) => {
    try {
      const result = await deleteComment(
        req.user!,
        String(req.params.postId),
        String(req.params.commentId)
      );
      return res.json(result);
    } catch (err) {
      return handleRouteError(res, err);
    }
  }
);

communityRouter.post(
  '/posts/:postId/comments/:commentId/solution',
  authenticateUser,
  requireVerifiedEmail,
  writeLimiter,
  async (req, res) => {
    try {
      const parsed = MarkSolutionSchema.parse(req.body);
      const result = await markCommentAsSolution(
        req.user!,
        String(req.params.postId),
        String(req.params.commentId),
        parsed.isSolution
      );
      return res.json(result);
    } catch (err) {
      return handleRouteError(res, err);
    }
  }
);

// --- Reports ---

communityRouter.post(
  '/reports',
  authenticateUser,
  requireVerifiedEmail,
  reportLimiter,
  async (req, res) => {
    try {
      const parsed = CreateReportSchema.parse(req.body);
      const result = await submitForumReport(req.user!, parsed);
      return res.status(201).json(result);
    } catch (err) {
      return handleRouteError(res, err);
    }
  }
);

communityRouter.get(
  '/reports',
  authenticateUser,
  requireVerifiedEmail,
  requireRole('moderator', 'admin'),
  async (req, res) => {
    try {
      const reports = await listPendingReports(req.user!);
      return res.json({ reports });
    } catch (err) {
      return handleRouteError(res, err);
    }
  }
);

communityRouter.post(
  '/reports/:reportId/process',
  authenticateUser,
  requireVerifiedEmail,
  requireRole('moderator', 'admin'),
  writeLimiter,
  async (req, res) => {
    try {
      const parsed = ProcessReportSchema.parse(req.body);
      const result = await processForumReport(req.user!, String(req.params.reportId), parsed);
      return res.json(result);
    } catch (err) {
      return handleRouteError(res, err);
    }
  }
);

// --- Community Tips ---

communityRouter.get(
  '/tips',
  authenticateUser,
  readLimiter,
  searchLimiter,
  async (req, res) => {
    try {
      const category = (req.query.category as string) || 'All';
      const curatedOnly = req.query.curatedOnly === 'true';
      const q = (req.query.q as string) || '';
      const limit = req.query.limit ? Number(req.query.limit) : 20;
      const cursor = (req.query.cursor as string) || undefined;
      const result = await listCommunityTips(req.user!, { category, curatedOnly, q, limit, cursor });
      return res.json(result);
    } catch (err) {
      return handleRouteError(res, err);
    }
  }
);

communityRouter.get(
  '/tips/:tipId',
  authenticateUser,
  readLimiter,
  async (req, res) => {
    try {
      const tip = await getCommunityTipById(req.user!, String(req.params.tipId));
      return res.json({ tip });
    } catch (err) {
      return handleRouteError(res, err);
    }
  }
);

communityRouter.post(
  '/tips',
  authenticateUser,
  requireVerifiedEmail,
  writeLimiter,
  async (req, res) => {
    try {
      const parsed = CreateTipSchema.parse(req.body);
      const idemKey = req.header('Idempotency-Key') || undefined;
      const result = await createCommunityTip(req.user!, parsed, idemKey);
      return res.status(201).json(result);
    } catch (err) {
      return handleRouteError(res, err);
    }
  }
);

communityRouter.patch(
  '/tips/:tipId',
  authenticateUser,
  requireVerifiedEmail,
  writeLimiter,
  async (req, res) => {
    try {
      const parsed = UpdateTipSchema.parse(req.body);
      const result = await updateCommunityTip(req.user!, String(req.params.tipId), parsed);
      return res.json(result);
    } catch (err) {
      return handleRouteError(res, err);
    }
  }
);

communityRouter.post(
  '/tips/:tipId/vote',
  authenticateUser,
  requireVerifiedEmail,
  writeLimiter,
  async (req, res) => {
    try {
      const parsed = TipVoteSchema.parse(req.body);
      const result = await toggleTipVote(req.user!, String(req.params.tipId), parsed.type);
      return res.json(result);
    } catch (err) {
      return handleRouteError(res, err);
    }
  }
);

communityRouter.delete(
  '/tips/:tipId',
  authenticateUser,
  requireVerifiedEmail,
  writeLimiter,
  async (req, res) => {
    try {
      const result = await deleteCommunityTip(req.user!, String(req.params.tipId));
      return res.json(result);
    } catch (err) {
      return handleRouteError(res, err);
    }
  }
);

communityRouter.post(
  '/tips/:tipId/curate',
  authenticateUser,
  requireVerifiedEmail,
  requireRole('moderator', 'admin'),
  writeLimiter,
  async (req, res) => {
    try {
      const parsed = CurateTipSchema.parse(req.body);
      const result = await curateCommunityTip(req.user!, String(req.params.tipId), parsed.isCurated);
      return res.json(result);
    } catch (err) {
      return handleRouteError(res, err);
    }
  }
);
