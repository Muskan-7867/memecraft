import { and, eq, inArray } from 'drizzle-orm'
import { db } from '#/db/index'
import { posts } from '#/db/schema/posts'
import { votes } from '#/db/schema/votes'
import { bookmarks } from '#/db/schema/bookmarks'
import { follows } from '#/db/schema/follows'
import { computeScores } from '#/lib/trending'
import type { PostOut } from '#/lib/types'

/** Relational include used by every post read (single query, no N+1). */
export const postWith = {
  author: { columns: { id: true, name: true, username: true, image: true, role: true } },
  media: true,
  categories: { with: { category: true } },
  tags: { with: { tag: true } },
  externalSource: true,
} as const

type PostRow = any

/** Recompute trending/hot scores for a post from its counters. */
export async function recomputePostScores(postId: string) {
  const post = await db.query.posts.findFirst({
    where: eq(posts.id, postId),
    columns: {
      id: true,
      upvotes: true,
      downvotes: true,
      commentCount: true,
      shareCount: true,
      qualifiedViews: true,
      publishedAt: true,
      createdAt: true,
    },
  })
  if (!post) return
  const { trendingScore, hotScore } = computeScores(
    {
      upvotes: post.upvotes,
      downvotes: post.downvotes,
      commentCount: post.commentCount,
      shareCount: post.shareCount,
      qualifiedViews: post.qualifiedViews,
    },
    post.publishedAt,
    post.createdAt,
  )
  await db.update(posts).set({ trendingScore, hotScore }).where(eq(posts.id, postId))
}

/** Maintain denormalized searchText (title + description + tags + categories). */
export async function rebuildSearchText(postId: string) {
  const post: any = await db.query.posts.findFirst({
    where: eq(posts.id, postId),
    columns: { title: true, description: true },
    with: {
      categories: { with: { category: true } },
      tags: { with: { tag: true } },
    },
  })
  if (!post) return
  const parts = [
    post.title,
    post.description ?? '',
    ...post.tags.map((t: any) => t.tag.name),
    ...post.categories.map((c: any) => c.category.name),
  ]
  await db
    .update(posts)
    .set({ searchText: parts.join(' ').toLowerCase() })
    .where(eq(posts.id, postId))
}

export async function toPostOutList(rows: PostRow[], viewerId?: string | null): Promise<PostOut[]> {
  if (!rows.length) return []
  const postIds = rows.map((r) => r.id)
  const authorIds = [...new Set(rows.map((r) => r.authorId))]

  const [voteRows, bookmarkRows, followRows] = await Promise.all([
    viewerId
      ? db.select().from(votes).where(and(eq(votes.userId, viewerId), inArray(votes.postId, postIds)))
      : Promise.resolve([] as any[]),
    viewerId
      ? db
          .select({ postId: bookmarks.postId })
          .from(bookmarks)
          .where(and(eq(bookmarks.userId, viewerId), inArray(bookmarks.postId, postIds)))
      : Promise.resolve([] as any[]),
    viewerId
      ? db
          .select({ followingId: follows.followingId })
          .from(follows)
          .where(and(eq(follows.followerId, viewerId), inArray(follows.followingId, authorIds)))
      : Promise.resolve([] as any[]),
  ])

  const voteMap = new Map(voteRows.map((v: any) => [v.postId, v.type]))
  const bookmarkSet = new Set(bookmarkRows.map((b: any) => b.postId))
  const followingSet = new Set(followRows.map((f: any) => f.followingId))

  return rows.map((r) =>
    toPostOut(r, voteMap.get(r.id) ?? null, bookmarkSet.has(r.id), followingSet.has(r.authorId)),
  )
}

export function toPostOut(
  r: PostRow,
  userVote: 'UP' | 'DOWN' | null,
  bookmarked: boolean,
  isFollowingAuthor: boolean,
): PostOut {
  return {
    id: r.id,
    slug: r.slug,
    title: r.title,
    description: r.description ?? null,
    status: r.status,
    upvotes: r.upvotes,
    downvotes: r.downvotes,
    commentCount: r.commentCount,
    shareCount: r.shareCount,
    viewCount: r.viewCount,
    qualifiedViews: r.qualifiedViews,
    trendingScore: r.trendingScore,
    hotScore: r.hotScore,
    publishedAt: r.publishedAt ? new Date(r.publishedAt).toISOString() : null,
    createdAt: new Date(r.createdAt).toISOString(),
    updatedAt: new Date(r.updatedAt).toISOString(),
    author: {
      id: r.author.id,
      name: r.author.name,
      username: r.author.username ?? '',
      image: r.author.image ?? null,
      role: r.author.role,
    },
    media: r.media
      ? {
          id: r.media.id,
          type: r.media.type,
          url: r.media.url,
          thumbnailUrl: r.media.thumbnailUrl ?? null,
          mimeType: r.media.mimeType,
          width: r.media.width ?? null,
          height: r.media.height ?? null,
          durationMs: r.media.durationMs ?? null,
        }
      : null,
    categories: (r.categories ?? []).map((pc: any) => ({
      id: pc.category.id,
      name: pc.category.name,
      slug: pc.category.slug,
      description: pc.category.description ?? null,
      icon: pc.category.icon ?? null,
      color: pc.category.color ?? null,
    })),
    tags: (r.tags ?? []).map((pt: any) => ({ id: pt.tag.id, name: pt.tag.name, slug: pt.tag.slug })),
    userVote,
    bookmarked,
    isFollowingAuthor,
    externalSource: r.externalSource
      ? {
          provider: r.externalSource.provider,
          externalId: r.externalSource.externalId,
          url: r.externalSource.url ?? null,
          attribution: r.externalSource.attribution ?? null,
        }
      : null,
  }
}
