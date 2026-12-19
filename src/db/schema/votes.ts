import { index, pgEnum, pgTable, timestamp, unique, uuid } from 'drizzle-orm/pg-core'
import { user } from './auth'
import { posts } from './posts'

export const voteTypeEnum = pgEnum('vote_type', ['UP', 'DOWN'])

export const votes = pgTable(
  'vote',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    postId: uuid('post_id')
      .notNull()
      .references(() => posts.id, { onDelete: 'cascade' }),
    type: voteTypeEnum('type').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    // One vote per user per post — changing a vote updates the row.
    unique('vote_user_post_unique').on(t.userId, t.postId),
    index('vote_post_idx').on(t.postId),
  ],
)

export type VoteRow = typeof votes.$inferSelect
