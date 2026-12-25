import { ObjectId, type Db, type Document, type Filter } from 'mongodb'
import { ensureIndexes, getDb } from '#/db/index'
import {
  categoriesCollection,
  templatesCollection,
  templateViewsCollection,
  type TemplateDoc,
  type TemplateViewDoc,
  COLLECTIONS,
} from '#/db/models'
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

const CATEGORY_LABELS: Record<string, string> = {
  'classic-memes': 'Classic Memes',
  animals: 'Animals',
  movies: 'Movies',
  gaming: 'Gaming',
  'reaction-memes': 'Reaction Memes',
  celebrities: 'Celebrities',
  'everyday-life': 'Everyday Life',
  'funny-situations': 'Funny Situations',
}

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

type TemplateRow = TemplateDoc & {
  categoryName?: string | null
  categorySlug?: string | null
  viewCount?: number
  recentViewCount?: number
}

function toOut(r: TemplateRow): TemplateOut {
  return {
    id: r._id.toString(),
    name: r.name,
    slug: r.slug,
    imageUrl: r.imageUrl,
    width: r.width,
    height: r.height,
    boxCount: r.boxCount,
    source: r.source,
    category:
      r.categoryId && r.categoryName
        ? { id: r.categoryId.toString(), name: r.categoryName, slug: r.categorySlug ?? '' }
        : null,
    isFeatured: r.isFeatured,
    isActive: r.isActive,
    usageCount: r.usageCount,
    viewCount: Number(r.viewCount ?? 0),
    createdAt: new Date(r.createdAt).toISOString(),
    updatedAt: new Date(r.updatedAt).toISOString(),
  }
}

async function fallbackImgflipTemplates(): Promise<TemplateOut[]> {
  const items = await fetchImgflipTemplates()
  const now = new Date().toISOString()
  return items.map((m, idx) => {
    const catSlug = guessCategorySlug(m.name)
    const isFeatured = FEATURED_NAMES.some((f) => m.name.toLowerCase().includes(f))
    return {
      id: `imgflip-${m.id}`,
      name: m.name,
      slug: `${slugify(m.name)}-${m.id}`.slice(0, 120),
      imageUrl: m.url,
      width: m.width || null,
      height: m.height || null,
      boxCount: m.boxCount || 2,
      source: 'imgflip',
      category: {
        id: catSlug,
        name: CATEGORY_LABELS[catSlug] ?? 'Classic Memes',
        slug: catSlug,
      },
      isFeatured,
      isActive: true,
      usageCount: Math.max(1, items.length - idx),
      viewCount: Math.max(1, (items.length - idx) * 10),
      createdAt: now,
      updatedAt: now,
    }
  })
}

type SortKind = 'popular' | 'newest' | 'trending'

const SORT_SPECS: Record<SortKind, Document> = {
  popular: { usageCount: -1, createdAt: -1, _id: -1 },
  newest: { createdAt: -1, _id: -1 },
  trending: { recentViewCount: -1, usageCount: -1, _id: -1 },
}

/**
 * Templates query with the category join and view counts computed in one
 * aggregation (replaces the old SQL subqueries + LEFT JOIN). Returns at
 * most `limit` docs after `offset`.
 */
async function queryTemplates(
  db: Db,
  match: Filter<TemplateDoc>,
  sort: SortKind,
  limit: number,
  offset = 0,
): Promise<TemplateRow[]> {
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
  const pipeline: Document[] = [
    { $match: match },
    {
      $lookup: {
        from: COLLECTIONS.categories,
        localField: 'categoryId',
        foreignField: '_id',
        as: 'category',
      },
    },
    {
      $lookup: {
        from: COLLECTIONS.templateViews,
        localField: '_id',
        foreignField: 'templateId',
        as: 'views',
      },
    },
    {
      $addFields: {
        categoryName: { $arrayElemAt: ['$category.name', 0] },
        categorySlug: { $arrayElemAt: ['$category.slug', 0] },
        viewCount: { $size: '$views' },
        recentViewCount: {
          $size: {
            $filter: {
              input: '$views',
              as: 'view',
              cond: { $gte: ['$$view.createdAt', since] },
            },
          },
        },
      },
    },
    { $project: { views: 0, category: 0 } },
    { $sort: SORT_SPECS[sort] },
  ]
  if (offset > 0) pipeline.push({ $skip: offset })
  pipeline.push({ $limit: limit })

  return templatesCollection(db).aggregate<TemplateRow>(pipeline).toArray()
}

async function categoryIdBySlug(db: Db, slug: string): Promise<ObjectId | null> {
  const cat = await categoriesCollection(db).findOne({ slug }, { projection: { _id: 1 } })
  return cat?._id ?? null
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export interface ListTemplatesInput {
  q?: string
  categorySlug?: string
  sort?: 'popular' | 'newest' | 'trending'
  limit?: number
  offset?: number
  featuredOnly?: boolean
}

function filterAndPaginateFallback(
  all: TemplateOut[],
  input: ListTemplatesInput,
): { items: TemplateOut[]; total: number; hasMore: boolean } {
  const limit = Math.min(60, Math.max(1, input.limit ?? 24))
  const offset = Math.max(0, input.offset ?? 0)
  const q = input.q?.trim().toLowerCase()

  const filtered = all.filter((t) => {
    if (input.categorySlug && t.category?.slug !== input.categorySlug) return false
    if (input.featuredOnly && !t.isFeatured) return false
    if (q && !t.name.toLowerCase().includes(q)) return false
    return true
  })

  if (input.sort === 'newest') {
    filtered.reverse()
  }

  return {
    items: filtered.slice(offset, offset + limit),
    total: filtered.length,
    hasMore: offset + limit < filtered.length,
  }
}

export async function listTemplatesImpl(
  input: ListTemplatesInput,
): Promise<{ items: TemplateOut[]; total: number; hasMore: boolean }> {
  const limit = Math.min(60, Math.max(1, input.limit ?? 24))
  const offset = Math.max(0, input.offset ?? 0)

  if (isDbAvailable()) {
    try {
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
      if (total > 0 || input.q?.trim() || input.categorySlug) {
        return { items: (rows as TemplateRow[]).map(toOut), total, hasMore: offset + limit < total }
      }
    } catch {
      markDbUnavailable()
    }
  }

  const all = await fallbackImgflipTemplates()
  return filterAndPaginateFallback(all, input)
}

export async function getTemplateBySlugImpl(slug: string): Promise<TemplateOut | null> {
  if (isDbAvailable()) {
    try {
      const rows = await baseSelect()
        .where(and(eq(templates.slug, slug), eq(templates.isActive, true)))
        .limit(1)
      const row = rows[0] as TemplateRow | undefined
      if (row) return toOut(row)
    } catch {
      markDbUnavailable()
    }
  }

  const all = await fallbackImgflipTemplates()
  return all.find((t) => t.slug === slug) ?? null
}

export async function getRelatedTemplatesImpl(templateId: string, limit = 8): Promise<TemplateOut[]> {
  try {
    const db = await getDb()
    if (ObjectId.isValid(templateId)) {
      const current = await templatesCollection(db).findOne(
        { _id: new ObjectId(templateId) },
        { projection: { categoryId: 1 } },
      )
      if (current?.categoryId) {
        const rows = await queryTemplates(
          db,
          { isActive: true, categoryId: current.categoryId, _id: { $ne: current._id } },
          'popular',
          limit,
        )
        return rows.map(toOut)
      }
    }
  } catch {
    /* Fall back to Imgflip */
  }

  const all = await fallbackImgflipTemplates()
  return all.filter((t) => t.id !== templateId).slice(0, limit)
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
  try {
    const db = await getDb()
    const active: Filter<TemplateDoc> = { isActive: true }
    const [featuredRows, trendingRows, popularRows, recentRows] = await Promise.all([
      queryTemplates(db, { ...active, isFeatured: true }, 'popular', 1),
      queryTemplates(db, active, 'trending', 8),
      queryTemplates(db, active, 'popular', 8),
      queryTemplates(db, active, 'newest', 8),
    ])

    if (popularRows.length > 0) {
      const byCategoryEntries = await Promise.all(
        HOME_CATEGORY_SLUGS.map(async (slug) => {
          const categoryId = await categoryIdBySlug(db, slug)
          if (!categoryId) return [slug, []] as const
          const rows = await queryTemplates(db, { ...active, categoryId }, 'popular', 8)
          return [slug, rows.map(toOut)] as const
        }),
      )
      const byCategory: Record<string, TemplateOut[]> = Object.fromEntries(byCategoryEntries)

      const featured = featuredRows[0] ? toOut(featuredRows[0]) : null
      return {
        featured,
        trending: trendingRows.map(toOut),
        popular: popularRows.map(toOut),
        recent: recentRows.map(toOut),
        byCategory,
      }
    }
  } catch {
    /* Fall back to Imgflip */
  }

  const all = await fallbackImgflipTemplates()
  const byCategory: Record<string, TemplateOut[]> = {}
  for (const slug of HOME_CATEGORY_SLUGS) {
    byCategory[slug] = all.filter((t) => t.category?.slug === slug).slice(0, 8)
  }
  return {
    featured: all.find((t) => t.isFeatured) ?? all[0] ?? null,
    trending: all.slice(0, 8),
    popular: all.slice(0, 8),
    recent: [...all].reverse().slice(0, 8),
    byCategory,
  }
}

export async function recordTemplateViewImpl(slug: string): Promise<{ ok: boolean }> {
  try {
    const db = await getDb()
    const row = await templatesCollection(db).findOne(
      { slug, isActive: true },
      { projection: { _id: 1 } },
    )
    if (!row) return { ok: false }
    const view: TemplateViewDoc = {
      _id: new ObjectId(),
      templateId: row._id,
      createdAt: new Date(),
    }
    await templateViewsCollection(db).insertOne(view)
    return { ok: true }
  } catch {
    return { ok: false }
  }
}

export async function recordTemplateUseImpl(slug: string): Promise<{ usageCount: number } | null> {
  try {
    const db = await getDb()
    const doc = await templatesCollection(db).findOneAndUpdate(
      { slug, isActive: true },
      { $inc: { usageCount: 1 }, $set: { updatedAt: new Date() } },
      { returnDocument: 'after', projection: { usageCount: 1 } },
    )
    return doc ? { usageCount: doc.usageCount } : null
  } catch {
    return null
  }
}

export async function syncImgflipTemplatesToDb(): Promise<{
  synced: number
  created: number
  updated: number
}> {
  const items = await fetchImgflipTemplates()
  if (!items.length) return { synced: 0, created: 0, updated: 0 }

  const db = await getDb()
  await ensureIndexes(db)

  const catRows = await categoriesCollection(db)
    .find({}, { projection: { _id: 1, slug: 1 } })
    .toArray()
  const catBySlug = new Map(catRows.map((c) => [c.slug, c._id]))

  let created = 0
  let updated = 0
  for (const item of items) {
    const slug = `${slugify(item.name)}-${item.id}`.slice(0, 120)
    const categoryId = catBySlug.get(guessCategorySlug(item.name)) ?? null
    const isFeatured = FEATURED_NAMES.some((f) => item.name.toLowerCase().includes(f))
    const sourceTemplateId = String(item.id)

    const res = await templatesCollection(db).updateOne(
      { source: 'imgflip', sourceTemplateId },
      {
        $set: {
          name: item.name,
          imageUrl: item.url,
          width: item.width || null,
          height: item.height || null,
          boxCount: item.boxCount || 2,
          updatedAt: new Date(),
        },
        $setOnInsert: {
          slug,
          source: 'imgflip',
          sourceTemplateId,
          categoryId,
          isFeatured,
          isActive: true,
          usageCount: 0,
          createdById: null,
          createdAt: new Date(),
        },
      },
      { upsert: true },
    )

    if (res.upsertedCount > 0) {
      created++
    } else {
      updated++
    }
  }
  return { synced: items.length, created, updated }
}
