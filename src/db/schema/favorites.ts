import { pgTable, timestamp, unique, uuid } from 'drizzle-orm/pg-core'
import { user } from './auth'
import { templates } from './templates'

export const favorites = pgTable(
  'favorite',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    templateId: uuid('template_id')
      .notNull()
      .references(() => templates.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique('favorite_user_template_unique').on(t.userId, t.templateId)],
)

export type FavoriteRow = typeof favorites.$inferSelect
