import { index, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core'
import { user } from './auth'

/** Audit log for administrative/moderation actions. */
export const moderationLogs = pgTable(
  'moderation_log',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    actorId: uuid('actor_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    targetType: text('target_type').notNull(), // POST | USER | COMMENT | REPORT | CATEGORY
    targetId: text('target_id').notNull(),
    action: text('action').notNull(), // APPROVE | REJECT | REMOVE | SUSPEND | ...
    reason: text('reason'),
    metadata: jsonb('metadata'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('moderation_log_target_idx').on(t.targetType, t.targetId),
    index('moderation_log_created_idx').on(t.createdAt),
  ],
)

export type ModerationLogRow = typeof moderationLogs.$inferSelect
