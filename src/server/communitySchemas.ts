import { z } from 'zod';

export const CommunityRoleSchema = z.enum(['member', 'moderator', 'admin']);

export const ForumCategorySchema = z.enum([
  'question',
  'showcase',
  'tip',
  'discussion',
  'identification',
]);

export const MAX_INLINE_COMMUNITY_IMAGE_CHARS = 350_000;

export function isTrustedCommunityImageUrl(val: string): boolean {
  if (val.startsWith('data:')) {
    if (val.length > MAX_INLINE_COMMUNITY_IMAGE_CHARS) return false;
    // Allow only base64 raster images; explicitly reject SVG (XSS vector) and non-base64 data URIs
    return /^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/i.test(val);
  }

  let parsed: URL;
  try {
    parsed = new URL(val);
  } catch {
    return false;
  }

  if (parsed.protocol === 'https:') {
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'firebasestorage.googleapis.com' ||
      host === 'storage.googleapis.com' ||
      host.endsWith('.firebasestorage.app')
    );
  }

  if (
    process.env.NODE_ENV !== 'production' &&
    parsed.protocol === 'http:' &&
    (parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost')
  ) {
    return true;
  }

  return false;
}

export const SafeImageUrlSchema = z
  .string()
  .max(MAX_INLINE_COMMUNITY_IMAGE_CHARS, 'Inline image exceeds maximum allowed size; upload to Firebase Storage instead.')
  .refine(isTrustedCommunityImageUrl, {
    message:
      'Image URL must be a controlled Firebase Storage URL or a valid raster base64 image (JPEG, PNG, WebP, GIF).',
  })
  .nullable()
  .optional();

export const SafeStoragePathSchema = z
  .string()
  .max(512)
  .regex(/^community\/[a-zA-Z0-9_-]+\/(posts|comments|tips)\/[a-zA-Z0-9_.-]+$/, {
    message: 'Invalid storage object path.',
  })
  .refine((val) => !val.includes('..'), {
    message: 'Invalid storage object path.',
  })
  .nullable()
  .optional();

export const CreatePostSchema = z.object({
  title: z.string().trim().min(3, 'Title must be at least 3 characters.').max(200, 'Title must be at most 200 characters.'),
  content: z.string().trim().min(10, 'Content must be at least 10 characters.').max(5000, 'Content must be at most 5000 characters.'),
  category: ForumCategorySchema,
  photoUrl: SafeImageUrlSchema,
  photoStoragePath: SafeStoragePathSchema,
  plantTag: z.string().trim().max(100).nullable().optional(),
});

export const UpdatePostSchema = z.object({
  title: z.string().trim().min(3).max(200).optional(),
  content: z.string().trim().min(10).max(5000).optional(),
  category: ForumCategorySchema.optional(),
  photoUrl: SafeImageUrlSchema,
  photoStoragePath: SafeStoragePathSchema,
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
  photoUrl: SafeImageUrlSchema,
  photoStoragePath: SafeStoragePathSchema,
});

export const UpdateCommentSchema = z.object({
  content: z.string().trim().min(1, 'Comment cannot be empty.').max(2000, 'Comment must be at most 2000 characters.'),
  photoUrl: SafeImageUrlSchema,
  photoStoragePath: SafeStoragePathSchema,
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
  photoUrl: SafeImageUrlSchema,
  photoStoragePath: SafeStoragePathSchema,
});

export const UpdateTipSchema = z.object({
  title: z.string().trim().min(3).max(120).optional(),
  tip: z.string().trim().min(10).max(1000).optional(),
  plantCategory: z.string().trim().min(1).max(60).optional(),
  photoUrl: SafeImageUrlSchema,
  photoStoragePath: SafeStoragePathSchema,
}).refine((data) => Object.keys(data).length > 0, {
  message: 'At least one field must be provided for update.',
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
