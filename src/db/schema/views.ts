import { boolean, index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core'
import { user } from './auth'
import { posts } from './posts'

/**
 * View events. Raw IPs are never stored — only a hashed viewerKey used for
 * qualified-view dedupe (one qualified view per viewer/post/24h).
 */
export const viewEvents = pgTable(
  'view_event',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    postId: uuid('post_id')
      .notNull()
      .references(() => posts.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').references(() => user.id, { onDelete: 'set null' }),
    viewerKey: text('viewer_key').notNull(),
    qualified: boolean('qualified').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('view_event_post_created_idx').on(t.postId, t.createdAt),
    index('view_event_viewer_post_created_idx').on(t.viewerKey, t.postId, t.createdAt),
  ],
)
