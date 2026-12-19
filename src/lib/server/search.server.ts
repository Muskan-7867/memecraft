import { and, eq, inArray, sql } from 'drizzle-orm'
import { db } from '#/db/index'
import { posts } from '#/db/schema/posts'
import { follows } from '#/db/schema/follows'
import { getSessionUser } from '#/lib/server/session.server'
import { postWith, toPostOutList } from '#/lib/server/serialize.server'
import { searchUsersImpl } from '#/lib/server/users.server'
import type { CreatorOut, PostOut } from '#/lib/types'

/**
 * Search over posts + users.
 * Posts use PostgreSQL full-text search (tsvector GIN index on
 * `post_search_fts_idx`) with ILIKE fallbacks across title/description/tags/
 * categories, ranked by ts_rank for relevance. Swap internals for a dedicated
 * engine later — the public shape (cursor over ranked ids) stays the same.
 * Cursor here is the last returned post id; ranking is recomputed per request
 * over a bounded candidate set (max 500), which is fine at community scale
 * and keeps pagination stable within a search session.
 */
export async function searchImpl(
  headers: Headers,
  input: {
    q: string
    type: 'posts' | 'users' | 'all'
    sort: 'relevance' | 'newest' | 'popular'
    limit: number
    cursor?: string
  },
): Promise<{ posts: PostOut[]; users: CreatorOut[]; nextCursor: string | null }> {
  const viewer = await getSessionUser(headers).catch(() => null)
  const q = input.q.trim()
  const wantPosts = input.type !== 'users'
  const wantUsers = input.type !== 'posts'

  let orderedIds: string[] = []
  if (wantPosts && q) {
    const like = `%${q}%`
    let rows: any[]
    if (input.sort === 'newest') {
      const r = await db.execute(sql`
        select "id" from "post"
        where "status" = 'PUBLISHED' and "deleted_at" is null
          and ("search_text" ilike ${like} or "title" ilike ${like})
        order by coalesce("published_at", "created_at") desc, "created_at" desc
        limit 500`)
      rows = (r as any).rows
    } else if (input.sort === 'popular') {
      const r = await db.execute(sql`
        select "id" from "post"
        where "status" = 'PUBLISHED' and "deleted_at" is null
          and ("search_text" ilike ${like} or "title" ilike ${like})
        order by "upvotes" desc, "comment_count" desc, "created_at" desc
        limit 500`)
      rows = (r as any).rows
    } else {
      const r = await db.execute(sql`
        select "id" from "post"
        where "status" = 'PUBLISHED' and "deleted_at" is null
          and (
            to_tsvector('english', "title" || ' ' || coalesce("description", '') || ' ' || "search_text")
              @@ plainto_tsquery('english', ${q})
            or "search_text" ilike ${like}
            or "title" ilike ${like}
          )
        order by ts_rank(
          to_tsvector('english', "title" || ' ' || coalesce("description", '') || ' ' || "search_text"),
          plainto_tsquery('english', ${q})
        ) desc, "upvotes" desc
        limit 500`)
      rows = (r as any).rows
    }
    orderedIds = rows.map((r: any) => String(r.id))
  } else if (wantPosts && !q) {
    // Empty query: newest published posts (discovery mode).
    const r = await db.execute(sql`
      select "id" from "post"
      where "status" = 'PUBLISHED' and "deleted_at" is null
      order by coalesce("published_at", "created_at") desc
      limit 500`)
    orderedIds = ((r as any).rows as any[]).map((x) => String(x.id))
  }

  let startIdx = 0
  if (input.cursor) {
    const idx = orderedIds.indexOf(input.cursor)
    if (idx >= 0) startIdx = idx + 1
  }
  const pageIds = orderedIds.slice(startIdx, startIdx + input.limit)
  const hasMorePosts = startIdx + input.limit < orderedIds.length

  let postRows: any[] = []
  if (pageIds.length) {
    postRows = await db.query.posts.findMany({
      where: inArray(posts.id, pageIds),
      with: postWith,
    })
    const byId = new Map(postRows.map((r: any) => [r.id, r]))
    postRows = pageIds.map((id) => byId.get(id)).filter(Boolean)
  }

  let users: CreatorOut[] = []
  if (wantUsers) {
    const userRows = await searchUsersImpl(q, 20)
    const ids = userRows.map((u) => u.id)
    let followingSet = new Set<string>()
    if (viewer && ids.length) {
      const f = await db
        .select({ followingId: follows.followingId })
        .from(follows)
        .where(and(eq(follows.followerId, viewer.id), inArray(follows.followingId, ids)))
      followingSet = new Set(f.map((x) => x.followingId))
    }
    users = userRows.map((u) => ({
      id: u.id,
      name: u.name,
      username: u.username ?? '',
      image: u.image ?? null,
      bio: u.bio ?? null,
      role: u.role,
      createdAt: u.createdAt.toISOString(),
      postCount: 0,
      totalUpvotes: 0,
      followerCount: 0,
      isFollowing: followingSet.has(u.id),
    }))
    // Enrich with real counts cheaply via per-user aggregates in one query.
    if (ids.length) {
      const [postStats, followerStats] = await Promise.all([
        db
          .select({
            authorId: posts.authorId,
            postCount: sql<number>`count(*)::int`,
            totalUpvotes: sql<number>`coalesce(sum(${posts.upvotes}),0)::int`,
          })
          .from(posts)
          .where(inArray(posts.authorId, ids))
          .groupBy(posts.authorId),
        db
          .select({ followingId: follows.followingId, c: sql<number>`count(*)::int` })
          .from(follows)
          .where(inArray(follows.followingId, ids))
          .groupBy(follows.followingId),
      ])
      const pm = new Map(postStats.map((s) => [s.authorId, s]))
      const fm = new Map(followerStats.map((s) => [s.followingId, Number(s.c)]))
      users = users.map((u) => ({
        ...u,
        postCount: Number(pm.get(u.id)?.postCount ?? 0),
        totalUpvotes: Number(pm.get(u.id)?.totalUpvotes ?? 0),
        followerCount: fm.get(u.id) ?? 0,
      }))
    }
  }

  return {
    posts: await toPostOutList(postRows, viewer?.id),
    users,
    nextCursor: hasMorePosts && pageIds.length ? pageIds[pageIds.length - 1]! : null,
  }
}
