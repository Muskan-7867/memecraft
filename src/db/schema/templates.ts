import {
  boolean,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core'
import { categories } from './categories'

/**
 * Meme templates. Sources: 'imgflip' (synced, see src/lib/providers) or
 * 'custom' (first-party uploads reviewed by admins). Only is_active rows are
 * shown publicly. usageCount increments when a template is opened in the
 * editor; template_views records landing-page views for trending/analytics.
 */
export const templates = pgTable(
  'template',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: text('name').notNull(),
    slug: text('slug').notNull().unique(),
    imageUrl: text('image_url').notNull(),
    width: integer('width'),
    height: integer('height'),
    boxCount: integer('box_count').notNull().default(2),
    source: text('source').notNull().default('custom'), // imgflip | custom
    sourceTemplateId: text('source_template_id'),
    categoryId: uuid('category_id').references(() => categories.id, { onDelete: 'set null' }),
    isFeatured: boolean('is_featured').notNull().default(false),
    isActive: boolean('is_active').notNull().default(true),
    usageCount: integer('usage_count').notNull().default(0),
    createdById: uuid('created_by_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    index('template_category_idx').on(t.categoryId),
    index('template_active_featured_idx').on(t.isActive, t.isFeatured),
    index('template_usage_idx').on(t.usageCount),
    index('template_created_idx').on(t.createdAt),
    unique('template_source_external_unique').on(t.source, t.sourceTemplateId),
  ],
)

export type TemplateRow = typeof templates.$inferSelect
export type NewTemplate = typeof templates.$inferInsert
