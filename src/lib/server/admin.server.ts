import { and, desc, eq, ilike, inArray, isNull, or, sql } from 'drizzle-orm'
import { db } from '#/db/index'
import { user as userTable } from '#/db/schema/auth'
import { posts } from '#/db/schema/posts'
import { comments } from '#/db/schema/comments'
import { reports } from '#/db/schema/reports'
import { categories } from '#/db/schema/categories'
import { moderationLogs } from '#/db/schema/moderation-logs'
import { votes } from '#/db/schema/votes'
import { requireRole } from '#/lib/server/session.server'
import { notify } from '#/lib/server/social.server'
import { postWith, recomputePostScores, toPostOutList } from '#/lib/server/serialize.server'
import { slugify } from '#/lib/utils'
import type { PostOut } from '#/lib/types'

async function logAction(
  actorId: string,
  targetType: string,
  targetId: string,
  action: string,
  reason?: string,
  metadata?: Record<string, unknown>,
) {
  await db.insert(moderationLogs).values({
    actorId,
    targetType,
    targetId,
    action,
    reason: reason ?? null,
    metadata: metadata ?? null,
  })
}

async function countWhere(table: any, cond?: any): Promise<number> {
  const [r] = await db.select({ c: sql<number>`count(*)::int` }).from(table).where(cond)
  return Number(r?.c ?? 0)
}

export async function getAdminStatsImpl(headers: Headers) {
  await requireRole(headers, 'MODERATOR')

  const [
    totalUsers,
    totalPosts,
    pendingPosts,
    publishedPosts,
    totalComments,
    openReports,
    totalVotes,
    totalViews,
    recentPosts,
    recentUsers,
    recentLogs,
    popular,
  ] = await Promise.all([
    countWhere(userTable),
    countWhere(posts, isNull(posts.deletedAt)),
    countWhere(posts, and(eq(posts.status, 'PENDING'), isNull(posts.deletedAt))),
    countWhere(posts, and(eq(posts.status, 'PUBLISHED'), isNull(posts.deletedAt))),
    countWhere(comments),
    countWhere(reports, eq(reports.status, 'OPEN')),
    countWhere(votes),
    db
      .select({ v: sql<number>`coalesce(sum(${posts.viewCount}),0)::int` })
      .from(posts)
      .then((r) => Number(r[0]?.v ?? 0)),
    db.query.posts.findMany({
      where: isNull(posts.deletedAt),
      with: postWith,
      orderBy: [desc(posts.createdAt)],
      limit: 5,
    }),
    db.select().from(userTable).orderBy(desc(userTable.createdAt)).limit(5),
    db.query.moderationLogs.findMany({
      with: { actor: { columns: { id: true, name: true, username: true } } },
      orderBy: [desc(moderationLogs.createdAt)],
      limit: 10,
    }),
    db.query.posts.findMany({
      where: and(eq(posts.status, 'PUBLISHED'), isNull(posts.deletedAt)),
      with: postWith,
      orderBy: [desc(posts.upvotes), desc(posts.createdAt)],
      limit: 5,
    }),
  ])

  return {
    totalUsers,
    activeUsers: totalUsers,
    totalPosts,
    pendingPosts,
    publishedPosts,
    totalComments,
    openReports,
    totalVotes,
    totalViews,
    recentPosts: await toPostOutList(recentPosts as any[]),
    recentUsers: recentUsers.map((u) => ({
      id: u.id,
      name: u.name,
      username: u.username ?? '',
      email: u.email,
      image: u.image ?? null,
      role: u.role,
      banned: u.banned,
      createdAt: u.createdAt.toISOString(),
    })),
    recentLogs: (recentLogs as any[]).map((l) => ({
      id: l.id,
      action: l.action,
      targetType: l.targetType,
      targetId: l.targetId,
      reason: l.reason ?? null,
      createdAt: new Date(l.createdAt).toISOString(),
      actor: l.actor ? { name: l.actor.name, username: l.actor.username ?? '' } : null,
    })),
    popularPosts: await toPostOutList(popular as any[]),
  }
}

export async function getPlatformSettingsImpl(headers: Headers) {
  await requireRole(headers, 'ADMIN')
  const { r2Configured } = await import('#/lib/storage/storage.server')
  const { giphyConfigured } = await import('#/lib/providers/providers.server')
  return {
    // Booleans only — never expose secret values to the client.
    appName: process.env.VITE_APP_NAME || 'MemeCraft',
    requirePostModeration: process.env.REQUIRE_POST_MODERATION !== 'false',
    storageBackend: r2Configured() ? 'Cloudflare R2' : 'Local disk (development)',
    redisConfigured: Boolean(process.env.REDIS_URL),
    giphyConfigured: giphyConfigured(),
    googleConfigured: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
    redditEnabled: process.env.REDDIT_PROVIDER_ENABLED === 'true',
    nodeEnv: process.env.NODE_ENV || 'development',
  }
}

export async function listAdminPostsImpl(
  headers: Headers,
  input: { status?: string; q?: string; limit?: number; offset?: number },
): Promise<{ items: PostOut[]; total: number }> {
  await requireRole(headers, 'MODERATOR')
  const conditions: any[] = [isNull(posts.deletedAt)]
  if (input.status && input.status !== 'ALL') conditions.push(eq(posts.status, input.status as any))
  if (input.q) {
    conditions.push(
      or(ilike(posts.title, `%${input.q}%`), ilike(posts.slug, `%${input.q}%`)),
    )
  }
  const limit = Math.min(100, Math.max(1, input.limit ?? 30))
  const offset = Math.max(0, input.offset ?? 0)

  const [rows, total] = await Promise.all([
    db.query.posts.findMany({
      where: and(...conditions),
      with: postWith,
      orderBy: [desc(posts.createdAt)],
      limit,
      offset,
    }),
    countWhere(posts, and(...conditions)),
  ])
  return { items: await toPostOutList(rows as any[], undefined), total }
}

export async function actOnPostImpl(
  headers: Headers,
  input: { postId: string; action: 'APPROVE' | 'REJECT' | 'REMOVE'; reason?: string },
): Promise<{ ok: boolean; status: string }> {
  const actor = await requireRole(headers, 'MODERATOR')
  const post = await db.query.posts.findFirst({
    where: eq(posts.id, input.postId),
    columns: { id: true, authorId: true, status: true },
  })
  if (!post) throw new Error('POST_NOT_FOUND')

  const nextStatus = input.action === 'APPROVE' ? 'PUBLISHED' : input.action === 'REJECT' ? 'REJECTED' : 'REMOVED'
  await db.transaction(async (tx) => {
    await tx
      .update(posts)
      .set({
        status: nextStatus as any,
        publishedAt: input.action === 'APPROVE' ? new Date() : undefined,
        deletedAt: input.action === 'REMOVE' ? new Date() : undefined,
      })
      .where(eq(posts.id, input.postId))
    await tx.insert(moderationLogs).values({
      actorId: actor.id,
      targetType: 'POST',
      targetId: input.postId,
      action: input.action,
      reason: input.reason ?? null,
    })
  })

  if (input.action === 'APPROVE') await recomputePostScores(input.postId)
  if (post.authorId !== actor.id) {
    await notify({
      userId: post.authorId,
      type: 'MODERATION',
      actorId: actor.id,
      postId: input.postId,
      message:
        input.action === 'APPROVE'
          ? 'Your post was approved and published'
          : input.action === 'REJECT'
            ? `Your post was rejected${input.reason ? `: ${input.reason}` : ''}`
            : `Your post was removed${input.reason ? `: ${input.reason}` : ''}`,
    })
  }
  return { ok: true, status: nextStatus }
}

export async function listAdminUsersImpl(
  headers: Headers,
  input: { q?: string; limit?: number; offset?: number },
) {
  await requireRole(headers, 'MODERATOR')
  const conditions: any[] = []
  if (input.q) {
    conditions.push(
      or(
        ilike(userTable.name, `%${input.q}%`),
        ilike(userTable.email, `%${input.q}%`),
        ilike(userTable.username, `%${input.q}%`),
      ),
    )
  }
  const limit = Math.min(100, Math.max(1, input.limit ?? 30))
  const offset = Math.max(0, input.offset ?? 0)
  const [rows, total] = await Promise.all([
    db
      .select()
      .from(userTable)
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(userTable.createdAt))
      .limit(limit)
      .offset(offset),
    countWhere(userTable, conditions.length ? and(...conditions) : undefined),
  ])

  const ids = rows.map((r) => r.id)
  const postCounts = ids.length
    ? await db
        .select({ authorId: posts.authorId, c: sql<number>`count(*)::int` })
        .from(posts)
        .where(inArray(posts.authorId, ids))
        .groupBy(posts.authorId)
    : []
  const pc = new Map(postCounts.map((r) => [r.authorId, Number(r.c)]))

  return {
    total,
    items: rows.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      username: u.username ?? '',
      image: u.image ?? null,
      bio: u.bio ?? null,
      role: u.role,
      banned: u.banned,
      createdAt: u.createdAt.toISOString(),
      postCount: pc.get(u.id) ?? 0,
    })),
  }
}

export async function actOnUserImpl(
  headers: Headers,
  input: { userId: string; action: 'SUSPEND' | 'UNSUSPEND' | 'MAKE_MODERATOR' | 'MAKE_USER'; reason?: string },
) {
  const actor = await requireRole(headers, 'ADMIN')
  if (actor.id === input.userId) throw new Error('CANNOT_ACT_ON_SELF')
  const target = await db.query.user.findFirst({
    where: eq(userTable.id, input.userId),
    columns: { id: true, role: true },
  })
  if (!target) throw new Error('USER_NOT_FOUND')

  const patch: Record<string, unknown> = {}
  if (input.action === 'SUSPEND') patch.banned = true
  if (input.action === 'UNSUSPEND') patch.banned = false
  if (input.action === 'MAKE_MODERATOR') patch.role = 'MODERATOR'
  if (input.action === 'MAKE_USER') patch.role = 'USER'

  await db.transaction(async (tx) => {
    await tx.update(userTable).set(patch).where(eq(userTable.id, input.userId))
    await tx.insert(moderationLogs).values({
      actorId: actor.id,
      targetType: 'USER',
      targetId: input.userId,
      action: input.action,
      reason: input.reason ?? null,
    })
  })
  return { ok: true }
}

export async function listReportsImpl(
  headers: Headers,
  input: { status?: string; limit?: number; offset?: number },
) {
  await requireRole(headers, 'MODERATOR')
  const conditions: any[] = []
  if (input.status && input.status !== 'ALL') conditions.push(eq(reports.status, input.status as any))
  const limit = Math.min(100, Math.max(1, input.limit ?? 30))
  const offset = Math.max(0, input.offset ?? 0)

  const [rows, total] = await Promise.all([
    db.query.reports.findMany({
      where: conditions.length ? and(...conditions) : undefined,
      with: {
        reporter: { columns: { id: true, name: true, username: true } },
        post: { columns: { id: true, slug: true, title: true, status: true } },
        comment: { columns: { id: true, body: true, postId: true } },
      },
      orderBy: [desc(reports.createdAt)],
      limit,
      offset,
    }),
    countWhere(reports, conditions.length ? and(...conditions) : undefined),
  ])

  return {
    total,
    items: (rows as any[]).map((r) => ({
      id: r.id,
      targetType: r.targetType,
      reason: r.reason,
      details: r.details ?? null,
      status: r.status,
      targetUserId: r.targetUserId ?? null,
      createdAt: new Date(r.createdAt).toISOString(),
      reporter: r.reporter ? { name: r.reporter.name, username: r.reporter.username ?? '' } : null,
      post: r.post ?? null,
      comment: r.comment ?? null,
    })),
  }
}

export async function actOnReportImpl(
  headers: Headers,
  input: { reportId: string; action: 'RESOLVE' | 'DISMISS' },
) {
  const actor = await requireRole(headers, 'MODERATOR')
  const report = await db.query.reports.findFirst({
    where: eq(reports.id, input.reportId),
    columns: { id: true, status: true },
  })
  if (!report) throw new Error('REPORT_NOT_FOUND')

  await db.transaction(async (tx) => {
    await tx
      .update(reports)
      .set({
        status: input.action === 'RESOLVE' ? 'RESOLVED' : 'DISMISSED',
        handledById: actor.id,
        handledAt: new Date(),
      })
      .where(eq(reports.id, input.reportId))
    await tx.insert(moderationLogs).values({
      actorId: actor.id,
      targetType: 'REPORT',
      targetId: input.reportId,
      action: input.action === 'RESOLVE' ? 'RESOLVE_REPORT' : 'DISMISS_REPORT',
    })
  })
  return { ok: true }
}

export async function createCategoryImpl(
  headers: Headers,
  input: { name: string; description?: string; icon?: string; color?: string; sortOrder?: number },
) {
  const actor = await requireRole(headers, 'ADMIN')
  const slug = slugify(input.name)
  const existing = await db.query.categories.findFirst({
    where: eq(categories.slug, slug),
    columns: { id: true },
  })
  if (existing) throw new Error('CATEGORY_SLUG_EXISTS')

  const [created] = await db
    .insert(categories)
    .values({
      name: input.name,
      slug,
      description: input.description ?? null,
      icon: input.icon ?? null,
      color: input.color ?? null,
      sortOrder: input.sortOrder ?? 0,
    })
    .returning()
  await logAction(actor.id, 'CATEGORY', created!.id, 'CREATE_CATEGORY')
  return created
}

export async function updateCategoryImpl(
  headers: Headers,
  input: { id: string; name: string; description?: string; icon?: string; color?: string; sortOrder?: number },
) {
  const actor = await requireRole(headers, 'ADMIN')
  const [updated] = await db
    .update(categories)
    .set({
      name: input.name,
      description: input.description ?? null,
      icon: input.icon ?? null,
      color: input.color ?? null,
      sortOrder: input.sortOrder ?? 0,
    })
    .where(eq(categories.id, input.id))
    .returning()
  if (!updated) throw new Error('CATEGORY_NOT_FOUND')
  await logAction(actor.id, 'CATEGORY', input.id, 'UPDATE_CATEGORY')
  return updated
}

export async function deleteCategoryImpl(headers: Headers, id: string) {
  const actor = await requireRole(headers, 'ADMIN')
  await db.transaction(async (tx) => {
    await tx.delete(categories).where(eq(categories.id, id))
    await tx.insert(moderationLogs).values({
      actorId: actor.id,
      targetType: 'CATEGORY',
      targetId: id,
      action: 'DELETE_CATEGORY',
    })
  })
  return { ok: true }
}

export async function getAnalyticsImpl(headers: Headers) {
  await requireRole(headers, 'MODERATOR')
  const days = 14
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000)

  const [postsByDay, usersByDay, commentsByDay, statusDist, categoryPopularity] = await Promise.all([
    db
      .select({ d: sql<string>`to_char(date_trunc('day', ${posts.createdAt}), 'YYYY-MM-DD')`, c: sql<number>`count(*)::int` })
      .from(posts)
      .where(sql`${posts.createdAt} >= ${since.toISOString()}::timestamptz`)
      .groupBy(sql`date_trunc('day', ${posts.createdAt})`)
      .orderBy(sql`date_trunc('day', ${posts.createdAt})`),
    db
      .select({ d: sql<string>`to_char(date_trunc('day', ${userTable.createdAt}), 'YYYY-MM-DD')`, c: sql<number>`count(*)::int` })
      .from(userTable)
      .where(sql`${userTable.createdAt} >= ${since.toISOString()}::timestamptz`)
      .groupBy(sql`date_trunc('day', ${userTable.createdAt})`)
      .orderBy(sql`date_trunc('day', ${userTable.createdAt})`),
    db
      .select({ d: sql<string>`to_char(date_trunc('day', ${comments.createdAt}), 'YYYY-MM-DD')`, c: sql<number>`count(*)::int` })
      .from(comments)
      .where(sql`${comments.createdAt} >= ${since.toISOString()}::timestamptz`)
      .groupBy(sql`date_trunc('day', ${comments.createdAt})`)
      .orderBy(sql`date_trunc('day', ${comments.createdAt})`),
    db.select({ status: posts.status, c: sql<number>`count(*)::int` }).from(posts).groupBy(posts.status),
    db.execute(sql`
      select c."name" as name, c."slug" as slug, count(p."id")::int as c
      from "category" c
      left join "post_category" pc on pc."category_id" = c."id"
      left join "post" p on p."id" = pc."post_id" and p."status" = 'PUBLISHED' and p."deleted_at" is null
      group by c."id", c."name", c."slug"
      order by count(p."id") desc
      limit 10`),
  ])

  const byDay = (rows: { d: string; c: number }[]) => {
    const map = new Map(rows.map((r) => [r.d, Number(r.c)]))
    const out: { date: string; count: number }[] = []
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(Date.now() - i * 24 * 60 * 60 * 1000)
      const key = d.toISOString().slice(0, 10)
      out.push({ date: key, count: map.get(key) ?? 0 })
    }
    return out
  }

  const [totalUsers, totalPosts, totalComments, totalViews, approvedToday] = await Promise.all([
    countWhere(userTable),
    countWhere(posts, isNull(posts.deletedAt)),
    countWhere(comments),
    db
      .select({ v: sql<number>`coalesce(sum(${posts.viewCount}),0)::int` })
      .from(posts)
      .then((r) => Number(r[0]?.v ?? 0)),
    countWhere(
      posts,
      and(eq(posts.status, 'PUBLISHED'), sql`${posts.publishedAt} >= ${new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()}::timestamptz`),
    ),
  ])

  const postsSeries = byDay(postsByDay as any)
  const usersSeries = byDay(usersByDay as any)
  return {
    postsByDay: postsSeries,
    usersByDay: usersSeries,
    dailyPosts: postsSeries.map((d) => ({ day: d.date, date: d.date, count: d.count })),
    dailyUsers: usersSeries.map((d) => ({ day: d.date, date: d.date, count: d.count })),
    commentsByDay: byDay(commentsByDay as any),
    statusDistribution: (statusDist as any[]).map((r) => ({ status: r.status, count: Number(r.c) })),
    categoryPopularity: (((categoryPopularity as any).rows ?? []) as any[]).map((r) => ({ name: r.name, slug: r.slug, count: Number(r.c) })),
    topCategories: (((categoryPopularity as any).rows ?? []) as any[]).map((r) => ({ name: r.name, slug: r.slug, count: Number(r.c), postCount: Number(r.c) })),
    totals: { totalUsers, totalPosts, totalComments, totalViews, approvedToday },
  }
}
