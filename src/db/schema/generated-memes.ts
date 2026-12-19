import { index, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core'
import { user } from './auth'
import { templates } from './templates'

/**
 * Saved meme projects. canvasJson is the Fabric.js serialized canvas
 * (editable project state); imageUrl points at the rendered PNG in object
 * storage (never stored in PostgreSQL).
 */
export const generatedMemes = pgTable(
  'generated_meme',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    title: text('title').notNull().default('Untitled meme'),
    templateId: uuid('template_id').references(() => templates.id, { onDelete: 'set null' }),
    imageUrl: text('image_url').notNull(),
    canvasJson: jsonb('canvas_json').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    index('generated_meme_user_created_idx').on(t.userId, t.createdAt),
    index('generated_meme_template_idx').on(t.templateId),
  ],
)

export type GeneratedMemeRow = typeof generatedMemes.$inferSelect
