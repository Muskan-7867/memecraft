import { and, desc, eq, ilike, sql } from 'drizzle-orm'
import { db } from '#/db/index'
import { templates } from '#/db/schema/templates'
import { categories } from '#/db/schema/categories'
import { templateViews } from '#/db/schema/template-views'
import { fetchImgflipTemplates } from '#/lib/providers/providers.server'
import { slugify } from '#/lib/utils'

export interface TemplateOut {
  id: string
  name: string
  slug: string
  imageUrl: string
  width: number | null
  height: number | null
  boxCount: number
  source: string
  category: { id: string; name: string; slug: string } | null
  isFeatured: boolean
  isActive: boolean
  usageCount: number
  viewCount: number
  createdAt: string
  updatedAt: string
}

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

export function guessCategorySlug(name: string): string {
  const n = name.toLowerCase()
  const has = (...words: string[]) => words.some((w) => n.includes(w))
  if (has('cat', 'dog', 'kitten', 'puppy', 'monkey', 'frog', 'bear', 'penguin', 'duck', 'goat', 'horse', 'animal', 'bird', 'shark', 'dolphin', 'lion', 'tiger')) return 'animals'
  if (has('game', 'gaming', 'pokemon', 'mario', 'zelda', 'minecraft', 'fortnite', 'xbox', 'playstation', 'controller', 'uno draw', 'video game', 'speedrun')) return 'gaming'
  if (has('movie', 'film', 'cinema', 'marvel', 'batman', 'joker', 'star wars', 'lord of the rings', 'harry potter', 'titanic', 'matrix', 'terminator', 'spiderman', 'spider-man', 'avengers', 'does not simply', 'spongebob', 'simpsons')) return 'movies'
  if (has('trump', 'obama', 'bernie', 'biden', 'oprah', 'kanye', 'elon', 'musk', 'celebrity', 'famous')) return 'celebrities'
  if (has('reaction', 'face', 'surprised', 'shocked', 'disgusted', 'approved', 'angry', 'crying', 'laughing', 'thinking', 'questioning', 'side eye', 'listening', 'waiting skeleton', 'expanding brain', 'left exit', 'drake', 'two buttons', 'change my mind', 'awkward', 'confused')) return 'reaction-memes'
  if (has('work', 'office', 'meeting', 'class', 'school', 'money', 'morning', 'monday', 'job', 'boss', 'email', 'deadline')) return 'everyday-life'
  if (FEATURED_NAMES.some((f) => n.includes(f))) return 'classic-memes'
  return 'funny-situations'
}

type TemplateRow = typeof templates.$inferSelect & {
  categoryName?: string | null
  categorySlug?: string | null
  viewCount?: number
}

function toOut(r: TemplateRow): TemplateOut {
  return {
    id: r.id,
    name: r.name,
    slug: r.slug,
    imageUrl: r.imageUrl,
    width: r.width,
    height: r.height,
    boxCount: r.boxCount,
    source: r.source,
    category:
      r.categoryId && r.categoryName
        ? { id: r.categoryId, name: r.categoryName, slug: r.categorySlug ?? '' }
        : null,
    isFeatured: r.isFeatured,
    isActive: r.isActive,
    usageCount: r.usageCount,
    viewCount: Number(r.viewCount ?? 0),
    createdAt: new Date(r.createdAt).toISOString(),
    updatedAt: new Date(r.updatedAt).toISOString(),
  }
}

const viewCountSql = sql<number>`(select count(*)::int from "template_view" tv where tv."template_id" = ${templates.id})`
const recentViewsSql = sql<number>`(select count(*)::int from "template_view" tv where tv."template_id" = ${templates.id} and tv."created_at" >= now() - interval '7 days')`

function baseSelect() {
  return db
    .select({
      id: templates.id,
      name: templates.name,
      slug: templates.slug,
      imageUrl: templates.imageUrl,
      width: templates.width,
      height: templates.height,
      boxCount: templates.boxCount,
      source: templates.source,
      sourceTemplateId: templates.sourceTemplateId,
      categoryId: templates.categoryId,
      isFeatured: templates.isFeatured,
      isActive: templates.isActive,
      usageCount: templates.usageCount,
      createdById: templates.createdById,
      createdAt: templates.createdAt,
      updatedAt: templates.updatedAt,
      categoryName: categories.name,
      categorySlug: categories.slug,
      viewCount: viewCountSql,
    })
    .from(templates)
    .leftJoin(categories, eq(templates.categoryId, categories.id))
}

export interface ListTemplatesInput {
  q?: string
  categorySlug?: string
  sort?: 'popular' | 'newest' | 'trending'
  limit?: number
  offset?: number
  featuredOnly?: boolean
}

export async function listTemplatesImpl(
  input: ListTemplatesInput,
): Promise<{ items: TemplateOut[]; total: number; hasMore: boolean }> {
  const limit = Math.min(60, Math.max(1, input.limit ?? 24))
  const offset = Math.max(0, input.offset ?? 0)
  const conditions: any[] = [eq(templates.isActive, true)]
  if (input.categorySlug) conditions.push(eq(categories.slug, input.categorySlug))
  if (input.featuredOnly) conditions.push(eq(templates.isFeatured, true))
  if (input.q?.trim()) conditions.push(ilike(templates.name, `%${input.q.trim()}%`))

  const orderBy =
    input.sort === 'newest'
      ? [desc(templates.createdAt), desc(templates.id)]
      : input.sort === 'trending'
        ? [desc(recentViewsSql), desc(templates.usageCount), desc(templates.id)]
        : [desc(templates.usageCount), desc(templates.createdAt), desc(templates.id)]

  const [rows, totalRows] = await Promise.all([
    baseSelect().where(and(...conditions)).orderBy(...orderBy).limit(limit).offset(offset),
    db
      .select({ c: sql<number>`count(*)::int` })
      .from(templates)
      .leftJoin(categories, eq(templates.categoryId, categories.id))
      .where(and(...conditions)),
  ])

  const total = Number(totalRows[0]?.c ?? 0)
  return { items: (rows as TemplateRow[]).map(toOut), total, hasMore: offset + limit < total }
}

export async function getTemplateBySlugImpl(slug: string): Promise<TemplateOut | null> {
  const rows = await baseSelect()
    .where(and(eq(templates.slug, slug), eq(templates.isActive, true)))
    .limit(1)
  const row = rows[0] as TemplateRow | undefined
  return row ? toOut(row) : null
}

export async function getRelatedTemplatesImpl(templateId: string, limit = 8): Promise<TemplateOut[]> {
  const current = await db.query.templates.findFirst({
    where: eq(templates.id, templateId),
    columns: { categoryId: true },
  })
  if (!current?.categoryId) return []
  const rows = await baseSelect()
    .where(
      and(
        eq(templates.isActive, true),
        eq(templates.categoryId, current.categoryId),
        sql`${templates.id} <> ${templateId}::uuid`,
      ),
    )
    .orderBy(desc(templates.usageCount), desc(templates.createdAt))
    .limit(limit)
  return (rows as TemplateRow[]).map(toOut)
}

export interface HomeSections {
  featured: TemplateOut | null
  trending: TemplateOut[]
  popular: TemplateOut[]
  recent: TemplateOut[]
  byCategory: Record<string, TemplateOut[]>
}

const HOME_CATEGORY_SLUGS = ['classic-memes', 'animals', 'reaction-memes', 'gaming', 'movies']

export async function getHomeSectionsImpl(): Promise<HomeSections> {
  const active = eq(templates.isActive, true)
  const [featuredRows, trendingRows, popularRows, recentRows] = await Promise.all([
    baseSelect()
      .where(and(active, eq(templates.isFeatured, true)))
      .orderBy(desc(templates.usageCount), desc(templates.createdAt))
      .limit(1),
    baseSelect().where(active).orderBy(desc(recentViewsSql), desc(templates.usageCount)).limit(8),
    baseSelect().where(active).orderBy(desc(templates.usageCount), desc(templates.createdAt)).limit(8),
    baseSelect().where(active).orderBy(desc(templates.createdAt)).limit(8),
  ])

  const byCategory: Record<string, TemplateOut[]> = {}
  await Promise.all(
    HOME_CATEGORY_SLUGS.map(async (slug) => {
      const rows = await baseSelect()
        .where(and(active, eq(categories.slug, slug)))
        .orderBy(desc(templates.usageCount), desc(templates.createdAt))
        .limit(8)
      byCategory[slug] = (rows as TemplateRow[]).map(toOut)
    }),
  )

  const featured = featuredRows[0] ? toOut(featuredRows[0] as TemplateRow) : null
  return {
    featured,
    trending: (trendingRows as TemplateRow[]).map(toOut),
    popular: (popularRows as TemplateRow[]).map(toOut),
    recent: (recentRows as TemplateRow[]).map(toOut),
    byCategory,
  }
}

export async function recordTemplateViewImpl(slug: string): Promise<{ ok: boolean }> {
  const row = await db.query.templates.findFirst({
    where: eq(templates.slug, slug),
    columns: { id: true, isActive: true },
  })
  if (!row || !row.isActive) return { ok: false }
  await db.insert(templateViews).values({ templateId: row.id })
  return { ok: true }
}

export async function recordTemplateUseImpl(slug: string): Promise<{ usageCount: number } | null> {
  const [row] = await db
    .update(templates)
    .set({ usageCount: sql`${templates.usageCount} + 1` })
    .where(and(eq(templates.slug, slug), eq(templates.isActive, true)))
    .returning({ usageCount: templates.usageCount })
  return row ?? null
}

export async function syncImgflipTemplatesToDb(): Promise<{
  synced: number
  created: number
  updated: number
}> {
  const items = await fetchImgflipTemplates()
  if (!items.length) return { synced: 0, created: 0, updated: 0 }

  const catRows = await db.select({ id: categories.id, slug: categories.slug }).from(categories)
  const catBySlug = new Map(catRows.map((c) => [c.slug, c.id]))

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
        .set({
          name: item.name,
          imageUrl: item.url,
          width: item.width || null,
          height: item.height || null,
          boxCount: item.boxCount || 2,
        })
        .where(and(eq(templates.source, 'imgflip'), eq(templates.sourceTemplateId, String(item.id))))
    }
  }
  return { synced: items.length, created, updated }
}
