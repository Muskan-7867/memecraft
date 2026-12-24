/**
 * Database seed for the Meme Template & Generator site.
 * Run: pnpm db:seed   (requires MONGODB_URI, see .env.example)
 *
 * - Creates indexes (unique slug, unique source + sourceTemplateId, ...).
 * - Ensures the standard template categories exist.
 * - Syncs Imgflip templates into the `templates` collection (idempotent
 *   upsert by source + sourceTemplateId), assigning categories heuristically.
 */
import 'dotenv/config'
import { closeDb, ensureIndexes, getDb } from './index'
import { categoriesCollection, type CategoryDoc } from './models'
import { syncImgflipTemplatesToDb } from '../lib/server/templates.server'
import { slugify } from '../lib/utils'

const CATEGORIES = [
  { name: 'Classic Memes', description: 'The timeless formats everyone recognizes.' },
  { name: 'Animals', description: 'Cats, dogs and other meme royalty.' },
  { name: 'Movies', description: 'Scenes and stills from film and TV.' },
  { name: 'Gaming', description: 'Boss fights, rage quits and glitches.' },
  { name: 'Reaction Memes', description: 'Faces that say it all.' },
  { name: 'Celebrities', description: 'Famous faces in famous moments.' },
  { name: 'Everyday Life', description: 'Work, school and Monday mornings.' },
  { name: 'Funny Situations', description: 'When reality writes the punchline.' },
]

async function main() {
  const db = await getDb()
  await ensureIndexes(db)
  console.log('[seed] Indexes ensured.')

  console.log('[seed] Ensuring categories…')
  const now = new Date()
  for (const [i, c] of CATEGORIES.entries()) {
    const slug = slugify(c.name)
    const doc: Omit<CategoryDoc, '_id' | 'createdAt'> = {
      name: c.name,
      slug,
      description: c.description,
      icon: null,
      color: null,
      sortOrder: i,
      updatedAt: now,
    }
    const res = await categoriesCollection(db).updateOne(
      { slug },
      { $set: doc, $setOnInsert: { createdAt: now } },
      { upsert: true },
    )
    if (res.upsertedCount > 0) console.log(`[seed] category + ${c.name}`)
  }

  console.log('[seed] Syncing Imgflip templates…')
  const { synced, created, updated } = await syncImgflipTemplatesToDb()
  if (!synced) {
    console.log('[seed] Imgflip unavailable or returned no templates — skipping template sync.')
    return
  }
  console.log(`[seed] Imgflip sync done: ${created} created, ${updated} updated (${synced} fetched).`)
}

main()
  .then(async () => {
    await closeDb()
  })
  .catch(async (err) => {
    console.error('[seed] Failed:', err)
    await closeDb().catch(() => {})
    process.exit(1)
  })
