import {
  doublePrecision,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core'
import { user } from './auth'

export const postStatusEnum = pgEnum('post_status', [
  'DRAFT',
  'PENDING',
  'PUBLISHED',
  'REJECTED',
  'REMOVED',
])

export const posts = pgTable(
  'post',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    slug: text('slug').notNull().unique(),
    title: text('title').notNull(),
    description: text('description'),
    authorId: uuid('author_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    status: postStatusEnum('status').notNull().default('PENDING'),

    // Denormalized engagement counters (updated transactionally with Vote/Comment writes)
    upvotes: integer('upvotes').notNull().default(0),
    downvotes: integer('downvotes').notNull().default(0),
    commentCount: integer('comment_count').notNull().default(0),
    shareCount: integer('share_count').notNull().default(0),
    viewCount: integer('view_count').notNull().default(0),
    qualifiedViews: integer('qualified_views').notNull().default(0),

    // Ranking scores (recomputed by trending worker; see src/lib/trending.ts)
    trendingScore: doublePrecision('trending_score').notNull().default(0),
    hotScore: doublePrecision('hot_score').notNull().default(0),

    // Denormalized plain text for search indexing
    searchText: text('search_text').notNull().default(''),

    publishedAt: timestamp('published_at', { withTimezone: true }),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    index('post_status_published_at_idx').on(t.status, t.publishedAt),
    index('post_status_hot_score_idx').on(t.status, t.hotScore),
    index('post_status_trending_score_idx').on(t.status, t.trendingScore),
    index('post_status_created_at_idx').on(t.status, t.createdAt),
    index('post_author_created_idx').on(t.authorId, t.createdAt),
    index('post_deleted_at_idx').on(t.deletedAt),
  ],
)

export type PostRow = typeof posts.$inferSelect
export type NewPost = typeof posts.$inferInsert
