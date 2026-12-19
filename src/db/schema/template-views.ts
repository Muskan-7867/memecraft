import { index, pgTable, timestamp, uuid } from 'drizzle-orm/pg-core'
import { templates } from './templates'

export const templateViews = pgTable(
  'template_view',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    templateId: uuid('template_id')
      .notNull()
      .references(() => templates.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('template_view_template_created_idx').on(t.templateId, t.createdAt)],
)
