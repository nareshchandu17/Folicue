import { z } from 'zod';

export const CommunityRoleSchema = z.enum(['member', 'moderator', 'admin']);

export const ForumCategorySchema = z.enum([
  'question',
  'showcase',
  'tip',
  'discussion',
  'identification',
]);

export const CreatePostSchema = z.object({
  title: z.string().trim().min(3, 'Title must be at least 3 characters.').max(200, 'Title must be at most 200 characters.'),
  content: z.string().trim().min(10, 'Content must be at least 10 characters.').max(5000, 'Content must be at most 5000 characters.'),
  category: ForumCategorySchema,
  photoUrl: z.string().max(1000000).nullable().optional(),
  plantTag: z.string().trim().max(100).nullable().optional(),
});

export const UpdatePostSchema = z.object({
  title: z.string().trim().min(3).max(200).optional(),
  content: z.string().trim().min(10).max(5000).optional(),
  category: ForumCategorySchema.optional(),
  photoUrl: z.string().max(1000000).nullable().optional(),
  plantTag: z.string().trim().max(100).nullable().optional(),
}).refine((data) => Object.keys(data).length > 0, {
  message: 'At least one field must be provided for update.',
});

export const PinPostSchema = z.object({
  isPinned: z.boolean(),
});

export const PostVisibilitySchema = z.object({
  status: z.enum(['active', 'hidden']),
});

export const CreateCommentSchema = z.object({
  content: z.string().trim().min(1, 'Comment cannot be empty.').max(2000, 'Comment must be at most 2000 characters.'),
  photoUrl: z.string().max(1000000).nullable().optional(),
});

export const MarkSolutionSchema = z.object({
  isSolution: z.boolean(),
});

export const ReportReasonSchema = z.enum([
  'spam',
  'harassment',
  'misleading',
  'inappropriate',
  'other',
]);

export const CreateReportSchema = z.object({
  targetType: z.enum(['post', 'comment']),
  targetId: z.string().trim().min(1).max(128),
  postId: z.string().trim().min(1).max(128),
  targetTitle: z.string().trim().max(200).nullable().optional(),
  targetContentSnippet: z.string().trim().max(500).nullable().optional(),
  reason: ReportReasonSchema,
  details: z.string().trim().max(1000).nullable().optional(),
});

export const ProcessReportSchema = z.object({
  status: z.enum(['reviewed', 'dismissed', 'actioned']),
  moderationAction: z.enum(['none', 'hide', 'delete']).optional().default('none'),
});

export const CreateTipSchema = z.object({
  title: z.string().trim().min(3, 'Title must be at least 3 characters.').max(120, 'Title must be at most 120 characters.').optional(),
  tip: z.string().trim().min(10, 'Tip must be at least 10 characters.').max(1000, 'Tip must be at most 1000 characters.'),
  plantCategory: z.string().trim().min(1).max(60).optional(),
});

export const TipVoteSchema = z.object({
  type: z.enum(['up', 'down']),
});

export const CurateTipSchema = z.object({
  isCurated: z.boolean(),
});

export const AssignRoleSchema = z.object({
  targetUid: z.string().trim().min(1).max(128),
  role: CommunityRoleSchema,
});
