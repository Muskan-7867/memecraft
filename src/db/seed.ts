/**
 * Database seed for the Meme Template & Generator site.
 * Run: pnpm db:seed
 *
 * - Ensures the standard template categories exist.
 * - Ensures demo accounts (admin / demo user).
 * - Syncs Imgflip templates into the `template` table (idempotent upsert by
 *   source + sourceTemplateId), assigning categories heuristically.
 *
 * Demo logins (local dev only):
 *   admin@memecraft.local / Admin123!
 *   alex@memecraft.local  / Demo1234!
 */
import 'dotenv/config'
import { hashPassword } from 'better-auth/crypto'
import { and, eq } from 'drizzle-orm'
import { db, pool } from './index'
import { user, account } from './schema/auth'
import { categories } from './schema/categories'
import { templates } from './schema/templates'
import { fetchImgflipTemplates } from '../lib/providers/providers.server'
import { guessCategorySlug } from '../lib/server/templates.server'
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

const FEATURED_NAMES = [
  'drake hotline bling',
  'distracted boyfriend',
  'two buttons',
  'change my mind',
  'this is fine',
  'uno draw 25 cards',
  'bernie i am once again asking',
  'success kid',
  'one does not simply',
  'mocking spongebob',
  'expanding brain',
  'left exit 12',
  'disaster girl',
  'surprised pikachu',
  'woman yelling at cat',
]

async function ensureUser(input: { name: string; email: string; username: string; role: 'ADMIN' | 'USER'; password: string; bio?: string }) {
  const existing = await db.query.user.findFirst({ where: eq(user.email, input.email), columns: { id: true } })
  if (existing) return existing.id
  const [row] = await db
    .insert(user)
    .values({ name: input.name, email: input.email, emailVerified: true, username: input.username, role: input.role, bio: input.bio })
    .returning()
  await db.insert(account).values({
    accountId: row!.id,
    providerId: 'credential',
    userId: row!.id,
    password: await hashPassword(input.password),
  })
  return row!.id
}

async function main() {
  console.log('[seed] Ensuring categories…')
  const catBySlug = new Map<string, string>()
  const existingCats = await db.select({ id: categories.id, slug: categories.slug }).from(categories)
  for (const c of existingCats) catBySlug.set(c.slug, c.id)
  for (const [i, c] of CATEGORIES.entries()) {
    const slug = slugify(c.name)
    if (catBySlug.has(slug)) continue
    const [row] = await db
      .insert(categories)
      .values({ name: c.name, slug, description: c.description, sortOrder: i })
      .returning()
    catBySlug.set(slug, row!.id)
    console.log(`[seed] category + ${c.name}`)
  }

  console.log('[seed] Ensuring demo users…')
  await ensureUser({
    name: 'MemeCraft Admin',
    email: 'admin@memecraft.local',
    username: 'admin',
    role: 'ADMIN',
    password: 'Admin123!',
    bio: 'Keeps the template library curated.',
  })
  await ensureUser({
    name: 'Alex Rivers',
    email: 'alex@memecraft.local',
    username: 'alexcreates',
    role: 'USER',
    password: 'Demo1234!',
    bio: 'Meme maker. Saves too many projects.',
  })

  console.log('[seed] Syncing Imgflip templates…')
  const items = await fetchImgflipTemplates()
  if (!items.length) {
    console.log('[seed] Imgflip unavailable or returned no templates — skipping template sync.')
    await pool.end()
    return
  }

  let created = 0
  let updated = 0
  for (const item of items) {
    const slug = `${slugify(item.name)}-${item.id}`.slice(0, 120)
    const categoryId = catBySlug.get(guessCategorySlug(item.name)) ?? null
    const isFeatured = FEATURED_NAMES.some((f) => item.name.toLowerCase().includes(f))
    const [inserted] = await db
      .insert(templates)
      .values({
        name: item.name,
        slug,
        imageUrl: item.url,
        width: item.width || null,
        height: item.height || null,
        boxCount: item.boxCount || 2,
        source: 'imgflip',
        sourceTemplateId: String(item.id),
        categoryId,
        isFeatured,
      })
      .onConflictDoNothing({ target: [templates.source, templates.sourceTemplateId] })
      .returning({ id: templates.id })

    if (inserted) {
      created++
    } else {
      updated++
      await db
        .update(templates)
        .set({ name: item.name, imageUrl: item.url, width: item.width || null, height: item.height || null, boxCount: item.boxCount || 2 })
        .where(and(eq(templates.source, 'imgflip'), eq(templates.sourceTemplateId, String(item.id))))
    }
  }
  console.log(`[seed] Imgflip sync done: ${created} created, ${updated} updated (${items.length} fetched).`)
  await pool.end()
}

main().catch(async (err) => {
  console.error('[seed] Failed:', err)
  await pool.end().catch(() => {})
  process.exit(1)
})
