import { pgTable, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core'
import { posts } from './posts'

/** Content provenance for externally-sourced media (Imgflip/GIPHY/Reddit…). */
export const externalSources = pgTable(
  'external_source',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    provider: text('provider').notNull(),
    externalId: text('external_id').notNull(),
    url: text('url'),
    attribution: text('attribution'),
    license: text('license'),
    postId: uuid('post_id')
      .unique()
      .references(() => posts.id, { onDelete: 'set null' }),
    fetchedAt: timestamp('fetched_at', { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique('external_source_provider_external_unique').on(t.provider, t.externalId)],
)

export type ExternalSourceRow = typeof externalSources.$inferSelect
