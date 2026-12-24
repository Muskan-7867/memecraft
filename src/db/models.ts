import type { Db, ObjectId } from 'mongodb'

/**
 * MongoDB document shapes (collections replace the old Postgres tables).
 * Field names are kept camelCase like the previous schema so server code
 * and API output stay unchanged.
 */

export interface CategoryDoc {
  _id: ObjectId
  name: string
  slug: string
  description?: string | null
  icon?: string | null
  color?: string | null
  sortOrder: number
  createdAt: Date
  updatedAt: Date
}

/**
 * Meme templates. Sources: 'imgflip' (synced, see src/lib/providers) or
 * 'custom' (first-party uploads reviewed by admins). Only isActive docs are
 * shown publicly. usageCount increments when a template is opened in the
 * editor; template_views records landing-page views for trending/analytics.
 */
export interface TemplateDoc {
  _id: ObjectId
  name: string
  slug: string
  imageUrl: string
  width: number | null
  height: number | null
  boxCount: number
  source: string // imgflip | custom
  sourceTemplateId: string | null
  categoryId: ObjectId | null
  isFeatured: boolean
  isActive: boolean
  usageCount: number
  createdById: ObjectId | null
  createdAt: Date
  updatedAt: Date
}

export interface TemplateViewDoc {
  _id: ObjectId
  templateId: ObjectId
  createdAt: Date
}

/** Legacy social-feed post (used by the trending worker in workers/). */
export interface PostDoc {
  _id: ObjectId
  slug: string
  title: string
  description?: string | null
  authorId: ObjectId
  status: 'DRAFT' | 'PENDING' | 'PUBLISHED' | 'REJECTED' | 'REMOVED'
  upvotes: number
  downvotes: number
  commentCount: number
  shareCount: number
  viewCount: number
  qualifiedViews: number
  trendingScore: number
  hotScore: number
  searchText: string
  publishedAt: Date | null
  deletedAt: Date | null
  createdAt: Date
  updatedAt: Date
}

/** Media binaries live in object storage, never in MongoDB. */
export interface MediaDoc {
  _id: ObjectId
  postId: ObjectId
  type: 'IMAGE' | 'GIF' | 'VIDEO'
  url: string
  thumbnailUrl?: string | null
  mimeType: string
  fileSize?: number | null
  width?: number | null
  height?: number | null
  durationMs?: number | null
  hash?: string | null
  createdAt: Date
  updatedAt: Date
}

/** View events. Raw IPs are never stored — only a hashed viewerKey. */
export interface ViewEventDoc {
  _id: ObjectId
  postId: ObjectId
  userId: ObjectId | null
  viewerKey: string
  qualified: boolean
  createdAt: Date
}

export const COLLECTIONS = {
  categories: 'categories',
  templates: 'templates',
  templateViews: 'template_views',
  posts: 'posts',
  media: 'media',
  viewEvents: 'view_events',
} as const

export function categoriesCollection(db: Db) {
  return db.collection<CategoryDoc>(COLLECTIONS.categories)
}

export function templatesCollection(db: Db) {
  return db.collection<TemplateDoc>(COLLECTIONS.templates)
}

export function templateViewsCollection(db: Db) {
  return db.collection<TemplateViewDoc>(COLLECTIONS.templateViews)
}

export function postsCollection(db: Db) {
  return db.collection<PostDoc>(COLLECTIONS.posts)
}

export function mediaCollection(db: Db) {
  return db.collection<MediaDoc>(COLLECTIONS.media)
}

export function viewEventsCollection(db: Db) {
  return db.collection<ViewEventDoc>(COLLECTIONS.viewEvents)
}
