import { index, pgTable, timestamp, unique, uuid } from 'drizzle-orm/pg-core'
import { user } from './auth'
import { posts } from './posts'

export const bookmarks = pgTable(
  'bookmark',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    postId: uuid('post_id')
      .notNull()
      .references(() => posts.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique('bookmark_user_post_unique').on(t.userId, t.postId),
    index('bookmark_user_created_idx').on(t.userId, t.createdAt),
  ],
)
