import { and, asc, eq, isNull } from 'drizzle-orm'
import { db } from '#/db/index'
import { posts } from '#/db/schema/posts'
import { comments } from '#/db/schema/comments'
import { reports } from '#/db/schema/reports'
import { getSessionUser, requireUser } from '#/lib/server/session.server'
import { notify } from '#/lib/server/social.server'
import { sql } from 'drizzle-orm'
import type { CommentOut } from '#/lib/types'

const authorWith = {
  author: { columns: { id: true, name: true, username: true, image: true, role: true } },
} as const

function serializeComment(row: any, viewerId?: string | null, children?: CommentOut[]): CommentOut {
  return {
    id: row.id,
    body: row.deletedAt ? '' : row.body,
    postId: row.postId,
    parentId: row.parentId ?? null,
    createdAt: new Date(row.createdAt).toISOString(),
    author: {
      id: row.author.id,
      name: row.author.name,
      username: row.author.username ?? '',
      image: row.author.image ?? null,
      role: row.author.role,
    },
    replies: children ?? [],
    isOwn: Boolean(viewerId && row.authorId === viewerId),
  }
}

export async function listCommentsImpl(headers: Headers, postId: string): Promise<CommentOut[]> {
  const viewer = await getSessionUser(headers).catch(() => null)
  const rows: any[] = await db.query.comments.findMany({
    where: eq(comments.postId, postId),
    with: authorWith,
    orderBy: [asc(comments.createdAt), asc(comments.id)],
  })

  const byParent = new Map<string | null, any[]>()
  for (const r of rows) {
    const key = r.parentId ?? null
    if (!byParent.has(key)) byParent.set(key, [])
    byParent.get(key)!.push(r)
  }

  const build = (parentId: string | null): CommentOut[] => {
    const out: CommentOut[] = []
    for (const row of byParent.get(parentId) ?? []) {
      const replies = build(row.id)
      if (row.deletedAt && replies.length === 0) continue
      out.push(serializeComment(row, viewer?.id, replies))
    }
    return out
  }
  return build(null)
}

export async function addCommentImpl(
  headers: Headers,
  input: { postId: string; body: string; parentId?: string },
): Promise<CommentOut> {
  const user = await requireUser(headers)
  const post = await db.query.posts.findFirst({
    where: and(eq(posts.id, input.postId), eq(posts.status, 'PUBLISHED'), isNull(posts.deletedAt)),
    columns: { id: true, authorId: true },
  })
  if (!post) throw new Error('POST_NOT_FOUND')

  let parent: { id: string; authorId: string } | null = null
  if (input.parentId) {
    const found = await db.query.comments.findFirst({
      where: and(eq(comments.id, input.parentId), eq(comments.postId, input.postId)),
      columns: { id: true, authorId: true, parentId: true },
    })
    if (!found) throw new Error('COMMENT_NOT_FOUND')
    parent = found
  }

  const created: any = await db.transaction(async (tx) => {
    const [comment] = await tx
      .insert(comments)
      .values({
        postId: input.postId,
        authorId: user.id,
        parentId: parent?.id ?? null,
        body: input.body.trim(),
      })
      .returning()
    await tx
      .update(posts)
      .set({ commentCount: sql`${posts.commentCount} + 1` })
      .where(eq(posts.id, input.postId))
    const full = await tx.query.comments.findFirst({
      where: eq(comments.id, comment.id),
      with: authorWith,
    })
    return full
  })

  const notifyUserId = parent ? parent.authorId : post.authorId
  if (notifyUserId !== user.id) {
    await notify({
      userId: notifyUserId,
      type: parent ? 'COMMENT_REPLIED' : 'POST_COMMENTED',
      actorId: user.id,
      postId: input.postId,
      message: parent ? `${user.name} replied to your comment` : `${user.name} commented on your post`,
    })
  }

  return serializeComment(created, user.id)
}

export async function deleteCommentImpl(headers: Headers, commentId: string): Promise<{ ok: boolean }> {
  const user = await requireUser(headers)
  const comment = await db.query.comments.findFirst({
    where: eq(comments.id, commentId),
    columns: { id: true, authorId: true, postId: true, deletedAt: true },
  })
  if (!comment) throw new Error('COMMENT_NOT_FOUND')
  const privileged = user.role === 'MODERATOR' || user.role === 'ADMIN'
  if (comment.authorId !== user.id && !privileged) throw new Error('FORBIDDEN')

  if (!comment.deletedAt) {
    await db.transaction(async (tx) => {
      await tx
        .update(comments)
        .set({ deletedAt: new Date(), body: '' })
        .where(eq(comments.id, commentId))
      await tx
        .update(posts)
        .set({ commentCount: sql`greatest(${posts.commentCount} - 1, 0)` })
        .where(eq(posts.id, comment.postId))
    })
  }
  return { ok: true }
}

export async function createReportImpl(
  headers: Headers,
  input: {
    targetType: 'POST' | 'COMMENT' | 'USER'
    postId?: string
    commentId?: string
    targetUserId?: string
    reason: string
    details?: string
  },
): Promise<{ ok: boolean }> {
  const user = await requireUser(headers)
  await db.insert(reports).values({
    reporterId: user.id,
    targetType: input.targetType,
    postId: input.postId ?? null,
    commentId: input.commentId ?? null,
    targetUserId: input.targetUserId ?? null,
    reason: input.reason,
    details: input.details ?? null,
  })
  return { ok: true }
}
