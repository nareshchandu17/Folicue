import express from 'express';
import { ZodError } from 'zod';
import {
  authenticateUser,
  requireRole,
  requireVerifiedEmail,
} from './authMiddleware';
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
  UpdatePostSchema,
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
  listPendingReports,
  markCommentAsSolution,
  processForumReport,
  setPostPinned,
  setPostVisibility,
  submitForumReport,
  togglePostLike,
  toggleTipVote,
  updateForumPost,
} from './communityService';

export const communityRouter = express.Router();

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

communityRouter.post(
  '/posts',
  authenticateUser,
  requireVerifiedEmail,
  async (req, res) => {
    try {
      const parsed = CreatePostSchema.parse(req.body);
      const result = await createForumPost(req.user!, parsed);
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

communityRouter.post(
  '/posts/:postId/comments',
  authenticateUser,
  requireVerifiedEmail,
  async (req, res) => {
    try {
      const parsed = CreateCommentSchema.parse(req.body);
      const result = await createComment(req.user!, String(req.params.postId), parsed);
      return res.status(201).json(result);
    } catch (err) {
      return handleRouteError(res, err);
    }
  }
);

communityRouter.delete(
  '/posts/:postId/comments/:commentId',
  authenticateUser,
  requireVerifiedEmail,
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

communityRouter.post(
  '/tips',
  authenticateUser,
  requireVerifiedEmail,
  async (req, res) => {
    try {
      const parsed = CreateTipSchema.parse(req.body);
      const result = await createCommunityTip(req.user!, parsed);
      return res.status(201).json(result);
    } catch (err) {
      return handleRouteError(res, err);
    }
  }
);

communityRouter.post(
  '/tips/:tipId/vote',
  authenticateUser,
  requireVerifiedEmail,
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
