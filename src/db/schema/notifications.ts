import { index, pgEnum, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core'
import { user } from './auth'
import { posts } from './posts'

export const notificationTypeEnum = pgEnum('notification_type', [
  'NEW_FOLLOWER',
  'POST_UPVOTED',
  'POST_COMMENTED',
  'COMMENT_REPLIED',
  'MODERATION',
  'SYSTEM',
])

export const notifications = pgTable(
  'notification',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    type: notificationTypeEnum('type').notNull(),
    actorId: uuid('actor_id').references(() => user.id, { onDelete: 'set null' }),
    postId: uuid('post_id').references(() => posts.id, { onDelete: 'set null' }),
    message: text('message'),
    readAt: timestamp('read_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('notification_user_read_created_idx').on(t.userId, t.readAt, t.createdAt)],
)

export type NotificationRow = typeof notifications.$inferSelect
