import { and, desc, eq, ilike, inArray, sql } from 'drizzle-orm'
import { db } from '#/db/index'
import { templates } from '#/db/schema/templates'
import { categories } from '#/db/schema/categories'
import { favorites } from '#/db/schema/favorites'
import { templateViews } from '#/db/schema/template-views'
import { getSessionUser, requireRole, requireUser } from '#/lib/server/session.server'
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
  isFavorite: boolean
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

/** Category heuristic for synced Imgflip templates (keywords in the name). */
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

type TemplateRow = typeof templates.$inferSelect & { categoryName?: string | null; categorySlug?: string | null; viewCount?: number }

function toOut(r: TemplateRow, isFavorite: boolean): TemplateOut {
  return {
    id: r.id,
    name: r.name,
    slug: r.slug,
    imageUrl: r.imageUrl,
    width: r.width,
    height: r.height,
    boxCount: r.boxCount,
    source: r.source,
    category: r.categoryId && r.categoryName ? { id: r.categoryId, name: r.categoryName, slug: r.categorySlug ?? '' } : null,
    isFeatured: r.isFeatured,
    isActive: r.isActive,
    usageCount: r.usageCount,
    viewCount: Number(r.viewCount ?? 0),
    createdAt: new Date(r.createdAt).toISOString(),
    updatedAt: new Date(r.updatedAt).toISOString(),
    isFavorite,
  }
}

async function favoriteSet(viewerId: string | undefined, ids: string[]): Promise<Set<string>> {
  if (!viewerId || !ids.length) return new Set()
  const rows = await db
    .select({ templateId: favorites.templateId })
    .from(favorites)
    .where(and(eq(favorites.userId, viewerId), inArray(favorites.templateId, ids)))
  return new Set(rows.map((r) => r.templateId))
}

async function serialize(rows: TemplateRow[], viewerId?: string): Promise<TemplateOut[]> {
  const favs = await favoriteSet(viewerId, rows.map((r) => r.id))
  return rows.map((r) => toOut(r, favs.has(r.id)))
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
  headers: Headers,
  input: ListTemplatesInput,
): Promise<{ items: TemplateOut[]; total: number; hasMore: boolean }> {
  const viewer = await getSessionUser(headers).catch(() => null)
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
    db.select({ c: sql<number>`count(*)::int` }).from(templates).leftJoin(categories, eq(templates.categoryId, categories.id)).where(and(...conditions)),
  ])

  const total = Number(totalRows[0]?.c ?? 0)
  return { items: await serialize(rows as any, viewer?.id), total, hasMore: offset + limit < total }
}

export async function getTemplateBySlugImpl(headers: Headers, slug: string): Promise<TemplateOut | null> {
  const viewer = await getSessionUser(headers).catch(() => null)
  const rows = await baseSelect()
    .where(and(eq(templates.slug, slug), eq(templates.isActive, true)))
    .limit(1)
  const row = rows[0] as any
  if (!row) return null
  const [out] = await serialize([row], viewer?.id)
  return out ?? null
}

export async function getRelatedTemplatesImpl(headers: Headers, templateId: string, limit = 8): Promise<TemplateOut[]> {
  const viewer = await getSessionUser(headers).catch(() => null)
  const current = await db.query.templates.findFirst({
    where: eq(templates.id, templateId),
    columns: { categoryId: true },
  })
  if (!current?.categoryId) return []
  const rows = await baseSelect()
    .where(and(eq(templates.isActive, true), eq(templates.categoryId, current.categoryId), sql`${templates.id} <> ${templateId}::uuid`))
    .orderBy(desc(templates.usageCount), desc(templates.createdAt))
    .limit(limit)
  return serialize(rows as any, viewer?.id)
}

export interface HomeSections {
  featured: TemplateOut | null
  trending: TemplateOut[]
  popular: TemplateOut[]
  recent: TemplateOut[]
  byCategory: Record<string, TemplateOut[]>
}

const HOME_CATEGORY_SLUGS = ['classic-memes', 'animals', 'reaction-memes', 'gaming', 'movies']

export async function getHomeSectionsImpl(headers: Headers): Promise<HomeSections> {
  const viewer = await getSessionUser(headers).catch(() => null)
  const active = eq(templates.isActive, true)
  const [featuredRows, trendingRows, popularRows, recentRows] = await Promise.all([
    baseSelect().where(and(active, eq(templates.isFeatured, true))).orderBy(desc(templates.usageCount), desc(templates.createdAt)).limit(1),
    baseSelect()
      .where(active)
      .orderBy(desc(recentViewsSql), desc(templates.usageCount))
      .limit(8),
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
      byCategory[slug] = await serialize(rows as any, viewer?.id)
    }),
  )

  const [featured] = await serialize(featuredRows as any, viewer?.id)
  return {
    featured: featured ?? null,
    trending: await serialize(trendingRows as any, viewer?.id),
    popular: await serialize(popularRows as any, viewer?.id),
    recent: await serialize(recentRows as any, viewer?.id),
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

/** Counts one editor open as template usage (drives Popular sorting). */
export async function recordTemplateUseImpl(slug: string): Promise<{ usageCount: number } | null> {
  const [row] = await db
    .update(templates)
    .set({ usageCount: sql`${templates.usageCount} + 1` })
    .where(and(eq(templates.slug, slug), eq(templates.isActive, true)))
    .returning({ usageCount: templates.usageCount })
  return row ?? null
}

export async function toggleFavoriteImpl(headers: Headers, templateId: string): Promise<{ favorite: boolean }> {
  const user = await requireUser(headers)
  const template = await db.query.templates.findFirst({
    where: eq(templates.id, templateId),
    columns: { id: true },
  })
  if (!template) throw new Error('TEMPLATE_NOT_FOUND')
  const [existing] = await db
    .select({ id: favorites.id })
    .from(favorites)
    .where(and(eq(favorites.userId, user.id), eq(favorites.templateId, templateId)))
    .limit(1)
  if (existing) {
    await db.delete(favorites).where(eq(favorites.id, existing.id))
    return { favorite: false }
  }
  await db.insert(favorites).values({ userId: user.id, templateId })
  return { favorite: true }
}

export async function listFavoritesImpl(headers: Headers): Promise<TemplateOut[]> {
  const user = await requireUser(headers)
  const rows = await db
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
    .from(favorites)
    .innerJoin(templates, eq(favorites.templateId, templates.id))
    .leftJoin(categories, eq(templates.categoryId, categories.id))
    .where(eq(favorites.userId, user.id))
    .orderBy(desc(favorites.createdAt))
  return serialize(rows as any, user.id)
}

// ---------------------------------------------------------------------------
// Imgflip sync + admin CRUD
// ---------------------------------------------------------------------------

export async function syncImgflipImpl(headers: Headers): Promise<{ synced: number; created: number; updated: number }> {
  await requireRole(headers, 'ADMIN')
  const items = await fetchImgflipTemplates()
  if (!items.length) throw new Error('IMGFLIP_UNAVAILABLE')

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

export async function adminListTemplatesImpl(
  headers: Headers,
  input: { q?: string; source?: string; offset?: number; limit?: number },
) {
  await requireRole(headers, 'MODERATOR')
  const limit = Math.min(100, Math.max(1, input.limit ?? 30))
  const offset = Math.max(0, input.offset ?? 0)
  const conditions: any[] = []
  if (input.q) conditions.push(ilike(templates.name, `%${input.q}%`))
  if (input.source) conditions.push(eq(templates.source, input.source))

  const [rows, totalRows] = await Promise.all([
    baseSelect().where(conditions.length ? and(...conditions) : undefined).orderBy(desc(templates.createdAt)).limit(limit).offset(offset),
    db.select({ c: sql<number>`count(*)::int` }).from(templates).where(conditions.length ? and(...conditions) : undefined),
  ])
  return {
    total: Number(totalRows[0]?.c ?? 0),
    items: await serialize(rows as any),
  }
}

async function uniqueTemplateSlug(name: string): Promise<string> {
  const base = slugify(name) || 'template'
  let slug = base
  let n = 2
  while (await db.query.templates.findFirst({ where: eq(templates.slug, slug), columns: { id: true } })) {
    slug = `${base}-${n++}`
  }
  return slug
}

export async function adminCreateTemplateImpl(
  headers: Headers,
  input: {
    name: string
    imageUrl: string
    width?: number
    height?: number
    boxCount?: number
    categoryId?: string | null
    isFeatured?: boolean
    source?: string
  },
) {
  const actor = await requireRole(headers, 'ADMIN')
  const slug = await uniqueTemplateSlug(input.name)
  const [created] = await db
    .insert(templates)
    .values({
      name: input.name,
      slug,
      imageUrl: input.imageUrl,
      width: input.width ?? null,
      height: input.height ?? null,
      boxCount: input.boxCount ?? 2,
      source: input.source ?? 'custom',
      categoryId: input.categoryId ?? null,
      isFeatured: input.isFeatured ?? false,
      createdById: actor.id,
    })
    .returning()
  return created
}

export async function adminUpdateTemplateImpl(
  headers: Headers,
  input: {
    id: string
    name?: string
    imageUrl?: string
    width?: number | null
    height?: number | null
    boxCount?: number
    categoryId?: string | null
    isFeatured?: boolean
    isActive?: boolean
  },
) {
  await requireRole(headers, 'ADMIN')
  const patch: Record<string, unknown> = {}
  if (input.name !== undefined) patch.name = input.name
  if (input.imageUrl !== undefined) patch.imageUrl = input.imageUrl
  if (input.width !== undefined) patch.width = input.width
  if (input.height !== undefined) patch.height = input.height
  if (input.boxCount !== undefined) patch.boxCount = input.boxCount
  if (input.categoryId !== undefined) patch.categoryId = input.categoryId
  if (input.isFeatured !== undefined) patch.isFeatured = input.isFeatured
  if (input.isActive !== undefined) patch.isActive = input.isActive

  const [updated] = await db.update(templates).set(patch).where(eq(templates.id, input.id)).returning()
  if (!updated) throw new Error('TEMPLATE_NOT_FOUND')
  return updated
}

export async function adminDeleteTemplateImpl(headers: Headers, id: string) {
  await requireRole(headers, 'ADMIN')
  // Favorites cascade; generated memes keep their image but lose the template link.
  await db.delete(templates).where(eq(templates.id, id))
  return { ok: true }
}

export async function getTemplateAnalyticsImpl(headers: Headers) {
  await requireRole(headers, 'MODERATOR')
  const { generatedMemes } = await import('#/db/schema/generated-memes')
  const days = 14
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000)

  const series = async (table: any, col: any) => {
    const rows = await db
      .select({
        d: sql<string>`to_char(date_trunc('day', ${col}), 'YYYY-MM-DD')`,
        c: sql<number>`count(*)::int`,
      })
      .from(table)
      .where(sql`${col} >= ${since.toISOString()}::timestamptz`)
      .groupBy(sql`date_trunc('day', ${col})`)
      .orderBy(sql`date_trunc('day', ${col})`)
    const map = new Map((rows as any[]).map((r) => [r.d, Number(r.c)]))
    const out: { date: string; count: number }[] = []
    for (let i = days - 1; i >= 0; i--) {
      const key = new Date(Date.now() - i * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
      out.push({ date: key, count: map.get(key) ?? 0 })
    }
    return out
  }

  const [viewsByDay, generatedByDay, templatesByDay, totals, topByUsage, categoryCounts] = await Promise.all([
    series(templateViews, templateViews.createdAt),
    series(generatedMemes, generatedMemes.createdAt),
    series(templates, templates.createdAt),
    db.execute(sql`
      select
        (select count(*)::int from "template") as templates,
        (select count(*)::int from "template" where "is_active") as active_templates,
        (select count(*)::int from "generated_meme") as generated,
        (select count(*)::int from "template_view") as views,
        (select count(*)::int from "favorite") as favorites,
        (select coalesce(sum("usage_count"),0)::int from "template") as total_usage`),
    baseSelect().where(eq(templates.isActive, true)).orderBy(desc(templates.usageCount), desc(templates.createdAt)).limit(8),
    db.execute(sql`
      select c."name" as name, c."slug" as slug, count(t."id")::int as count
      from "category" c
      left join "template" t on t."category_id" = c."id" and t."is_active"
      group by c."id", c."name", c."slug"
      order by count(t."id") desc`),
  ])

  const t: any = (totals as any).rows?.[0] ?? {}
  return {
    totals: {
      templates: Number(t.templates ?? 0),
      activeTemplates: Number(t.active_templates ?? 0),
      generated: Number(t.generated ?? 0),
      views: Number(t.views ?? 0),
      favorites: Number(t.favorites ?? 0),
      totalUsage: Number(t.total_usage ?? 0),
    },
    viewsByDay,
    generatedByDay,
    templatesByDay,
    topByUsage: await serialize(topByUsage as any),
    categoryCounts: (((categoryCounts as any).rows ?? []) as any[]).map((r) => ({
      name: r.name,
      slug: r.slug,
      count: Number(r.count),
    })),
  }
}
