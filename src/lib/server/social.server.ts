import { createHash } from 'node:crypto'
import { and, eq, gte, isNull, sql } from 'drizzle-orm'
import { db } from '#/db/index'
import { posts } from '#/db/schema/posts'
import { votes } from '#/db/schema/votes'
import { bookmarks } from '#/db/schema/bookmarks'
import { follows } from '#/db/schema/follows'
import { notifications } from '#/db/schema/notifications'
import { viewEvents } from '#/db/schema/views'
import { user as userTable } from '#/db/schema/auth'
import { clientIp, getSessionUser, requireUser } from '#/lib/server/session.server'
import { recomputePostScores } from '#/lib/server/serialize.server'
import { enqueue, QUEUE_NAMES } from '#/lib/queues/queue.server'

export async function notify(input: {
  userId: string
  type: 'NEW_FOLLOWER' | 'POST_UPVOTED' | 'POST_COMMENTED' | 'COMMENT_REPLIED' | 'MODERATION' | 'SYSTEM'
  actorId?: string | null
  postId?: string | null
  message?: string
}) {
  await db.insert(notifications).values({
    userId: input.userId,
    type: input.type,
    actorId: input.actorId ?? null,
    postId: input.postId ?? null,
    message: input.message ?? null,
  })
}

export interface VoteResult {
  upvotes: number
  downvotes: number
  userVote: 'UP' | 'DOWN' | null
}

/**
 * Toggle/change vote. One Vote row per (user, post) enforced by a unique
 * constraint; counters are adjusted in the same transaction so they can
 * never drift from the Vote rows.
 */
export async function voteImpl(headers: Headers, postId: string, type: 'UP' | 'DOWN'): Promise<VoteResult> {
  const user = await requireUser(headers)
  const post = await db.query.posts.findFirst({
    where: and(eq(posts.id, postId), eq(posts.status, 'PUBLISHED'), isNull(posts.deletedAt)),
    columns: { id: true, authorId: true },
  })
  if (!post) throw new Error('POST_NOT_FOUND')

  const result = await db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(votes)
      .where(and(eq(votes.userId, user.id), eq(votes.postId, postId)))
      .limit(1)

    let userVote: 'UP' | 'DOWN' | null
    let deltaUp = 0
    let deltaDown = 0

    if (!existing) {
      await tx.insert(votes).values({ userId: user.id, postId, type })
      userVote = type
      if (type === 'UP') deltaUp = 1
      else deltaDown = 1
    } else if (existing.type === type) {
      await tx.delete(votes).where(eq(votes.id, existing.id))
      userVote = null
      if (type === 'UP') deltaUp = -1
      else deltaDown = -1
    } else {
      await tx.update(votes).set({ type }).where(eq(votes.id, existing.id))
      userVote = type
      if (type === 'UP') {
        deltaUp = 1
        deltaDown = -1
      } else {
        deltaUp = -1
        deltaDown = 1
      }
    }

    const [updated] = await tx
      .update(posts)
      .set({
        upvotes: sql`greatest(${posts.upvotes} + ${deltaUp}, 0)`,
        downvotes: sql`greatest(${posts.downvotes} + ${deltaDown}, 0)`,
      })
      .where(eq(posts.id, postId))
      .returning({ upvotes: posts.upvotes, downvotes: posts.downvotes })

    return {
      upvotes: Math.max(0, updated!.upvotes),
      downvotes: Math.max(0, updated!.downvotes),
      userVote,
      isNewUpvote: userVote === 'UP' && !existing,
    }
  })

  if (result.isNewUpvote && post.authorId !== user.id) {
    await notify({
      userId: post.authorId,
      type: 'POST_UPVOTED',
      actorId: user.id,
      postId,
      message: `${user.name} upvoted your post`,
    })
  }

  void enqueue(QUEUE_NAMES.trending, 'recompute-post', { postId }).then(async (queued) => {
    if (!queued) await recomputePostScores(postId)
  })

  return { upvotes: result.upvotes, downvotes: result.downvotes, userVote: result.userVote }
}

export async function toggleBookmarkImpl(headers: Headers, postId: string): Promise<{ bookmarked: boolean }> {
  const user = await requireUser(headers)
  const [existing] = await db
    .select({ id: bookmarks.id })
    .from(bookmarks)
    .where(and(eq(bookmarks.userId, user.id), eq(bookmarks.postId, postId)))
    .limit(1)

  if (existing) {
    await db.delete(bookmarks).where(eq(bookmarks.id, existing.id))
    return { bookmarked: false }
  }
  await db.insert(bookmarks).values({ userId: user.id, postId })
  return { bookmarked: true }
}

export async function toggleFollowImpl(
  headers: Headers,
  followingId: string,
): Promise<{ following: boolean; followerCount: number }> {
  const user = await requireUser(headers)
  if (user.id === followingId) throw new Error('CANNOT_FOLLOW_SELF')
  const target = await db.query.user.findFirst({
    where: eq(userTable.id, followingId),
    columns: { id: true, name: true },
  })
  if (!target) throw new Error('USER_NOT_FOUND')

  const [existing] = await db
    .select({ id: follows.id })
    .from(follows)
    .where(and(eq(follows.followerId, user.id), eq(follows.followingId, followingId)))
    .limit(1)

  let following: boolean
  if (existing) {
    await db.delete(follows).where(eq(follows.id, existing.id))
    following = false
  } else {
    await db.insert(follows).values({ followerId: user.id, followingId })
    following = true
    await notify({
      userId: followingId,
      type: 'NEW_FOLLOWER',
      actorId: user.id,
      message: `${user.name} started following you`,
    })
  }

  const countRows = await db
    .select({ c: sql<number>`count(*)::int` })
    .from(follows)
    .where(eq(follows.followingId, followingId))
  return { following, followerCount: Number(countRows[0]?.c ?? 0) }
}

export async function recordShareImpl(_headers: Headers, postId: string): Promise<{ shareCount: number }> {
  const [updated] = await db
    .update(posts)
    .set({ shareCount: sql`${posts.shareCount} + 1` })
    .where(eq(posts.id, postId))
    .returning({ shareCount: posts.shareCount })
  void enqueue(QUEUE_NAMES.trending, 'recompute-post', { postId }).then(async (queued) => {
    if (!queued) await recomputePostScores(postId)
  })
  return { shareCount: updated?.shareCount ?? 0 }
}

/**
 * Qualified-view recording with anti-manipulation dedupe: a view is
 * "qualified" once per viewer per post per 24h window. Raw IPs are never
 * stored — only a hash (viewerKey).
 */
export async function recordViewImpl(headers: Headers, postId: string): Promise<{ recorded: boolean }> {
  const viewer = await getSessionUser(headers).catch(() => null)
  const ip = clientIp(headers)
  const ua = headers.get('user-agent') || ''
  const viewerKey = createHash('sha256')
    .update(`${ip}|${ua}|${viewer?.id ?? 'anon'}`)
    .digest('hex')

  const since = new Date(Date.now() - 24 * 60 * 60 * 1000)
  const [recent] = await db
    .select({ id: viewEvents.id })
    .from(viewEvents)
    .where(and(eq(viewEvents.postId, postId), eq(viewEvents.viewerKey, viewerKey), gte(viewEvents.createdAt, since)))
    .limit(1)

  const qualified = !recent
  await db.transaction(async (tx) => {
    await tx.insert(viewEvents).values({
      postId,
      userId: viewer?.id ?? null,
      viewerKey,
      qualified,
    })
    await tx
      .update(posts)
      .set({
        viewCount: sql`${posts.viewCount} + 1`,
        qualifiedViews: qualified ? sql`${posts.qualifiedViews} + 1` : posts.qualifiedViews,
      })
      .where(eq(posts.id, postId))
  })
  return { recorded: true }
}

export async function deleteMyPostImpl(headers: Headers, postId: string): Promise<{ ok: boolean }> {
  const user = await requireUser(headers)
  const post = await db.query.posts.findFirst({
    where: eq(posts.id, postId),
    columns: { authorId: true },
  })
  if (!post) throw new Error('POST_NOT_FOUND')
  if (post.authorId !== user.id && user.role === 'USER') throw new Error('FORBIDDEN')
  await db
    .update(posts)
    .set({ deletedAt: new Date(), status: 'REMOVED' })
    .where(eq(posts.id, postId))
  return { ok: true }
}
