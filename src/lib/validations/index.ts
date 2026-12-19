import { z } from 'zod'

export const feedVariantSchema = z.enum(['hot', 'trending', 'fresh', 'top', 'random', 'following'])

export const paginationSchema = z.object({
  limit: z.number().int().min(1).max(50).default(20),
  cursor: z.string().optional(),
})

export const getFeedSchema = paginationSchema.extend({
  feed: feedVariantSchema.default('hot'),
  categorySlug: z.string().optional(),
  userId: z.string().optional(), // profile posts filter (public, by user id)
  tagSlug: z.string().optional(),
  mediaType: z.enum(['IMAGE', 'GIF', 'VIDEO']).optional(),
})

export const voteSchema = z.object({
  postId: z.string().min(1),
  type: z.enum(['UP', 'DOWN']),
})

export const addCommentSchema = z.object({
  postId: z.string().min(1),
  body: z.string().trim().min(1, 'Comment cannot be empty').max(2000),
  parentId: z.string().optional(),
})

export const reportSchema = z.object({
  targetType: z.enum(['POST', 'COMMENT', 'USER']),
  postId: z.string().optional(),
  commentId: z.string().optional(),
  targetUserId: z.string().optional(),
  reason: z.string().trim().min(2).max(120),
  details: z.string().trim().max(1000).optional(),
})

export const toggleBookmarkSchema = z.object({ postId: z.string().min(1) })

export const toggleFollowSchema = z.object({
  followingId: z.string().min(1),
})

export const recordViewSchema = z.object({ postId: z.string().min(1) })

export const recordShareSchema = z.object({ postId: z.string().min(1) })

export const searchSchema = z.object({
  q: z.string().trim().max(120).default(''),
  type: z.enum(['posts', 'users', 'all']).default('all'),
  sort: z.enum(['relevance', 'newest', 'popular']).default('relevance'),
  limit: z.number().int().min(1).max(50).default(20),
  cursor: z.string().optional(),
})

export const updateProfileSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_]{3,30}$/, '3–30 characters: letters, numbers, underscores')
    .optional(),
  bio: z.string().trim().max(300).optional(),
  image: z.string().url().or(z.literal('')).optional(),
})

export const markNotificationsSchema = z.object({
  all: z.boolean().default(false),
  notificationId: z.string().optional(),
})

export const adminPostActionSchema = z.object({
  postId: z.string().min(1),
  action: z.enum(['APPROVE', 'REJECT', 'REMOVE']),
  reason: z.string().trim().max(500).optional(),
})

export const adminUserActionSchema = z.object({
  userId: z.string().min(1),
  action: z.enum(['SUSPEND', 'UNSUSPEND', 'MAKE_MODERATOR', 'MAKE_USER']),
  reason: z.string().trim().max(500).optional(),
})

export const adminReportActionSchema = z.object({
  reportId: z.string().min(1),
  action: z.enum(['RESOLVE', 'DISMISS']),
})

export const categoryInputSchema = z.object({
  name: z.string().trim().min(1).max(60),
  description: z.string().trim().max(300).optional(),
  icon: z.string().trim().max(60).optional(),
  color: z.string().trim().max(32).optional(),
  sortOrder: z.number().int().min(0).max(9999).default(0),
})

export type FeedVariant = z.infer<typeof feedVariantSchema>
