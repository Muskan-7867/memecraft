import { integer, pgEnum, pgTable, text, timestamp, uuid, index } from 'drizzle-orm/pg-core'
import { posts } from './posts'

export const mediaTypeEnum = pgEnum('media_type', ['IMAGE', 'GIF', 'VIDEO'])

/** Media binaries live in object storage (R2/local), never in PostgreSQL. */
export const media = pgTable(
  'media',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    postId: uuid('post_id')
      .notNull()
      .unique()
      .references(() => posts.id, { onDelete: 'cascade' }),
    type: mediaTypeEnum('type').notNull().default('IMAGE'),
    url: text('url').notNull(),
    thumbnailUrl: text('thumbnail_url'),
    mimeType: text('mime_type').notNull(),
    fileSize: integer('file_size'),
    width: integer('width'),
    height: integer('height'),
    durationMs: integer('duration_ms'),
    // SHA-256 of source bytes — duplicate detection
    hash: text('hash').unique(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [index('media_type_idx').on(t.type)],
)

export type MediaRow = typeof media.$inferSelect
export type NewMedia = typeof media.$inferInsert
