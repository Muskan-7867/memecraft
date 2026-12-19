import { and, desc, eq, inArray, isNull, sql } from 'drizzle-orm'
import { db } from '#/db/index'
import { posts } from '#/db/schema/posts'
import { bookmarks } from '#/db/schema/bookmarks'
import { follows } from '#/db/schema/follows'
import { postCategories } from '#/db/schema/categories'
import { postTags } from '#/db/schema/tags'
import { getSessionUser, requireUser } from '#/lib/server/session.server'
import { postWith, toPostOutList } from '#/lib/server/serialize.server'
import type { PageOut, PostOut } from '#/lib/types'
import type { getFeedSchema } from '#/lib/validations'
import type { z } from 'zod'

type GetFeedInput = z.infer<typeof getFeedSchema>

// --- Cursor helpers (tuple cursors over the feed's sort keys + id) ----------
function encodeCursor(payload: Record<string, unknown>): string {
  return Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')
}

function decodeCursor<T>(cursor?: string): T | null {
  if (!cursor) return null
  try {
    return JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as T
  } catch {
    return null
  }
}

export async function getFeedImpl(
  headers: Headers,
  input: GetFeedInput,
): Promise<PageOut<PostOut>> {
  const viewer = await getSessionUser(headers)
  const limit = input.limit
  const conditions: any[] = [eq(posts.status, 'PUBLISHED'), isNull(posts.deletedAt)]

  if (input.userId) conditions.push(eq(posts.authorId, input.userId))
  if (input.categorySlug) {
    conditions.push(
      sql`exists (select 1 from "post_category" pc join "category" c on c."id" = pc."category_id" where pc."post_id" = ${posts.id} and c."slug" = ${input.categorySlug})`,
    )
  }
  if (input.tagSlug) {
    conditions.push(
      sql`exists (select 1 from "post_tag" pt join "tag" t on t."id" = pt."tag_id" where pt."post_id" = ${posts.id} and t."slug" = ${input.tagSlug})`,
    )
  }
  if (input.mediaType) {
    conditions.push(
      sql`exists (select 1 from "media" m where m."post_id" = ${posts.id} and m."type" = ${input.mediaType})`,
    )
  }
  if (input.feed === 'following') {
    if (!viewer) return { items: [], nextCursor: null }
    const followRows = await db
      .select({ followingId: follows.followingId })
      .from(follows)
      .where(eq(follows.followerId, viewer.id))
    const ids = followRows.map((f) => f.followingId)
    if (!ids.length) return { items: [], nextCursor: null }
    conditions.push(inArray(posts.authorId, ids))
  }

  // Random feed: sample from a bounded hot pool, shuffled server-side.
  if (input.feed === 'random') {
    const pool = await db
      .select({ id: posts.id })
      .from(posts)
      .where(and(...conditions))
      .orderBy(desc(posts.hotScore), desc(posts.createdAt))
      .limit(300)
    const shuffled = pool.sort(() => Math.random() - 0.5).slice(0, limit)
    const rows: any[] = await db.query.posts.findMany({
      where: inArray(posts.id, shuffled.map((p) => p.id)),
      with: postWith,
    })
    const byId = new Map(rows.map((r) => [r.id, r]))
    const ordered = shuffled.map((p) => byId.get(p.id)).filter(Boolean)
    return { items: await toPostOutList(ordered, viewer?.id), nextCursor: null }
  }

  // Sort keys + tuple-cursor predicate + orderBy per feed.
  let orderBy: any
  let cursorPredicate: any = null
  const cursor = decodeCursor<any>(input.cursor)

  if (input.feed === 'hot') {
    orderBy = [desc(posts.hotScore), desc(posts.createdAt), desc(posts.id)]
    if (cursor) {
      cursorPredicate = sql`row(${posts.hotScore}, ${posts.createdAt}, ${posts.id}) < row(${cursor.h}::double precision, ${cursor.c}::timestamptz, ${cursor.id}::uuid)`
    }
  } else if (input.feed === 'trending') {
    orderBy = [desc(posts.trendingScore), desc(posts.createdAt), desc(posts.id)]
    if (cursor) {
      cursorPredicate = sql`row(${posts.trendingScore}, ${posts.createdAt}, ${posts.id}) < row(${cursor.h}::double precision, ${cursor.c}::timestamptz, ${cursor.id}::uuid)`
    }
  } else if (input.feed === 'top') {
    orderBy = [desc(posts.upvotes), desc(posts.commentCount), desc(posts.createdAt), desc(posts.id)]
    if (cursor) {
      cursorPredicate = sql`row(${posts.upvotes}, ${posts.commentCount}, ${posts.createdAt}, ${posts.id}) < row(${cursor.u}::integer, ${cursor.cc}::integer, ${cursor.c}::timestamptz, ${cursor.id}::uuid)`
    }
  } else {
    // fresh (default)
    const eff = sql`coalesce(${posts.publishedAt}, ${posts.createdAt})`
    orderBy = [desc(eff), desc(posts.createdAt), desc(posts.id)]
    if (cursor) {
      cursorPredicate = sql`row(coalesce(${posts.publishedAt}, ${posts.createdAt}), ${posts.createdAt}, ${posts.id}) < row(${cursor.p}::timestamptz, ${cursor.c}::timestamptz, ${cursor.id}::uuid)`
    }
  }

  if (cursorPredicate) conditions.push(cursorPredicate)

  const rows: any[] = await db.query.posts.findMany({
    where: and(...conditions),
    with: postWith,
    orderBy,
    limit: limit + 1,
  })

  const hasMore = rows.length > limit
  const page = hasMore ? rows.slice(0, limit) : rows
  let nextCursor: string | null = null
  if (hasMore && page.length) {
    const last = page[page.length - 1]
    if (input.feed === 'hot' || input.feed === 'trending') {
      nextCursor = encodeCursor({
        h: input.feed === 'hot' ? last.hotScore : last.trendingScore,
        c: new Date(last.createdAt).toISOString(),
        id: last.id,
      })
    } else if (input.feed === 'top') {
      nextCursor = encodeCursor({
        u: last.upvotes,
        cc: last.commentCount,
        c: new Date(last.createdAt).toISOString(),
        id: last.id,
      })
    } else {
      nextCursor = encodeCursor({
        p: new Date(last.publishedAt ?? last.createdAt).toISOString(),
        c: new Date(last.createdAt).toISOString(),
        id: last.id,
      })
    }
  }

  return { items: await toPostOutList(page, viewer?.id), nextCursor }
}

export async function getPostBySlugImpl(
  headers: Headers,
  slug: string,
): Promise<PostOut | null> {
  const viewer = await getSessionUser(headers)
  const row: any = await db.query.posts.findFirst({
    where: and(eq(posts.slug, slug), isNull(posts.deletedAt)),
    with: postWith,
  })
  if (!row) return null
  const privileged =
    viewer && (viewer.id === row.authorId || viewer.role === 'MODERATOR' || viewer.role === 'ADMIN')
  if (row.status !== 'PUBLISHED' && !privileged) return null
  const [out] = await toPostOutList([row], viewer?.id)
  return out ?? null
}

export async function getRelatedPostsImpl(headers: Headers, postId: string): Promise<PostOut[]> {
  const viewer = await getSessionUser(headers)
  const [catRows, tagRows] = await Promise.all([
    db.select({ categoryId: postCategories.categoryId }).from(postCategories).where(eq(postCategories.postId, postId)),
    db.select({ tagId: postTags.tagId }).from(postTags).where(eq(postTags.postId, postId)),
  ])
  const catIds = catRows.map((c) => c.categoryId)
  const tagIds = tagRows.map((t) => t.tagId)
  const orParts: any[] = []
  if (catIds.length)
    orParts.push(sql`exists (select 1 from "post_category" pc where pc."post_id" = ${posts.id} and pc."category_id" in (${sql.join(catIds.map((id) => sql`${id}`), sql`, `)}))`)
  if (tagIds.length)
    orParts.push(sql`exists (select 1 from "post_tag" pt where pt."post_id" = ${posts.id} and pt."tag_id" in (${sql.join(tagIds.map((id) => sql`${id}`), sql`, `)}))`)
  if (!orParts.length) return []

  const rows: any[] = await db.query.posts.findMany({
    where: and(
      eq(posts.status, 'PUBLISHED'),
      isNull(posts.deletedAt),
      sql`${posts.id} <> ${postId}::uuid`,
      sql`(${sql.join(orParts.map((p) => sql`(${p})`), sql` or `)})`,
    ),
    with: postWith,
    orderBy: [desc(posts.upvotes), desc(posts.createdAt)],
    limit: 6,
  })
  return toPostOutList(rows, viewer?.id)
}

export async function getBookmarksImpl(
  headers: Headers,
  cursor?: string,
  limit = 20,
): Promise<PageOut<PostOut>> {
  const user = await requireUser(headers)
  const decoded = decodeCursor<any>(cursor)
  const conditions: any[] = [
    eq(bookmarks.userId, user.id),
    sql`exists (select 1 from "post" p where p."id" = ${bookmarks.postId} and p."status" = 'PUBLISHED' and p."deleted_at" is null)`,
  ]
  if (decoded) {
    conditions.push(
      sql`row(${bookmarks.createdAt}, ${bookmarks.id}) < row(${decoded.c}::timestamptz, ${decoded.id}::uuid)`,
    )
  }
  const rows: any[] = await db.query.bookmarks.findMany({
    where: and(...conditions),
    with: { post: { with: postWith } },
    orderBy: [desc(bookmarks.createdAt), desc(bookmarks.id)],
    limit: limit + 1,
  })
  const hasMore = rows.length > limit
  const page = (hasMore ? rows.slice(0, limit) : rows)
  return {
    items: await toPostOutList(page.map((r) => r.post).filter(Boolean), user.id),
    nextCursor: hasMore
      ? encodeCursor({ c: new Date(page[page.length - 1]!.createdAt).toISOString(), id: page[page.length - 1]!.id })
      : null,
  }
}

export async function getMyPostsImpl(
  headers: Headers,
  cursor?: string,
  limit = 20,
): Promise<PageOut<PostOut>> {
  const user = await requireUser(headers)
  const decoded = decodeCursor<any>(cursor)
  const conditions: any[] = [eq(posts.authorId, user.id), isNull(posts.deletedAt)]
  if (decoded) {
    conditions.push(
      sql`row(${posts.createdAt}, ${posts.id}) < row(${decoded.c}::timestamptz, ${decoded.id}::uuid)`,
    )
  }
  const rows: any[] = await db.query.posts.findMany({
    where: and(...conditions),
    with: postWith,
    orderBy: [desc(posts.createdAt), desc(posts.id)],
    limit: limit + 1,
  })
  const hasMore = rows.length > limit
  const page = hasMore ? rows.slice(0, limit) : rows
  return {
    items: await toPostOutList(page, user.id),
    nextCursor: hasMore
      ? encodeCursor({ c: new Date(page[page.length - 1]!.createdAt).toISOString(), id: page[page.length - 1]!.id })
      : null,
  }
}

export async function listPublishedPostSlugs(limit = 1000) {
  return db
    .select({ slug: posts.slug, updatedAt: posts.updatedAt })
    .from(posts)
    .where(and(eq(posts.status, 'PUBLISHED'), isNull(posts.deletedAt)))
    .orderBy(desc(posts.publishedAt))
    .limit(limit)
}
