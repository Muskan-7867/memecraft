import { check, index, pgTable, timestamp, unique, uuid } from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'
import { user } from './auth'

export const follows = pgTable(
  'follow',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    followerId: uuid('follower_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    followingId: uuid('following_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique('follow_pair_unique').on(t.followerId, t.followingId),
    index('follow_following_idx').on(t.followingId),
    index('follow_follower_idx').on(t.followerId),
    // Database-level guard: users cannot follow themselves.
    check('follow_not_self', sql`${t.followerId} <> ${t.followingId}`),
  ],
)
