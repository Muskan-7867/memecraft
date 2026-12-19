import { and, asc, desc, eq, ilike, inArray, isNull, or, sql } from 'drizzle-orm'
import { db } from '#/db/index'
import { user as userTable } from '#/db/schema/auth'
import { posts } from '#/db/schema/posts'
import { follows } from '#/db/schema/follows'
import { notifications } from '#/db/schema/notifications'
import { categories } from '#/db/schema/categories'
import { tags } from '#/db/schema/tags'
import { postTags } from '#/db/schema/tags'
import { getSessionUser, requireUser, toCurrentUser } from '#/lib/server/session.server'
import type {
  CategoryOut,
  CreatorOut,
  CurrentUserOut,
  NotificationOut,
  TagOut,
} from '#/lib/types'

export async function getMeImpl(headers: Headers): Promise<CurrentUserOut | null> {
  const user = await getSessionUser(headers)
  return user ? toCurrentUser(user) : null
}

export async function checkUsernameImpl(username: string): Promise<{ available: boolean }> {
  const existing = await db.query.user.findFirst({
    where: eq(userTable.username, username.toLowerCase()),
    columns: { id: true },
  })
  return { available: !existing }
}

async function creatorStats(userIds: string[]) {
  if (!userIds.length) return new Map<string, { postCount: number; totalUpvotes: number; followerCount: number; followingCount: number }>()

  const [postStats, followerStats, followingStats] = await Promise.all([
    db
      .select({
        authorId: posts.authorId,
        postCount: sql<number>`count(*)::int`,
        totalUpvotes: sql<number>`coalesce(sum(${posts.upvotes}), 0)::int`,
      })
      .from(posts)
      .where(and(inArray(posts.authorId, userIds), eq(posts.status, 'PUBLISHED'), isNull(posts.deletedAt)))
      .groupBy(posts.authorId),
    db
      .select({ followingId: follows.followingId, c: sql<number>`count(*)::int` })
      .from(follows)
      .where(inArray(follows.followingId, userIds))
      .groupBy(follows.followingId),
    db
      .select({ followerId: follows.followerId, c: sql<number>`count(*)::int` })
      .from(follows)
      .where(inArray(follows.followerId, userIds))
      .groupBy(follows.followerId),
  ])

  const map = new Map<string, { postCount: number; totalUpvotes: number; followerCount: number; followingCount: number }>()
  for (const id of userIds) map.set(id, { postCount: 0, totalUpvotes: 0, followerCount: 0, followingCount: 0 })
  for (const s of postStats) {
    const m = map.get(s.authorId)!
    m.postCount = Number(s.postCount)
    m.totalUpvotes = Number(s.totalUpvotes)
  }
  for (const s of followerStats) map.get(s.followingId)!.followerCount = Number(s.c)
  for (const s of followingStats) map.get(s.followerId)!.followingCount = Number(s.c)
  return map
}

export interface ProfileOut extends CreatorOut {
  followingCount: number
  isOwnProfile: boolean
}

export async function getProfileImpl(headers: Headers, username: string): Promise<ProfileOut | null> {
  const viewer = await getSessionUser(headers).catch(() => null)
  const row = await db.query.user.findFirst({
    where: eq(userTable.username, username.toLowerCase()),
  })
  if (!row) return null

  const stats = await creatorStats([row.id])
  const s = stats.get(row.id)!
  let isFollowing = false
  if (viewer && viewer.id !== row.id) {
    const [f] = await db
      .select({ id: follows.id })
      .from(follows)
      .where(and(eq(follows.followerId, viewer.id), eq(follows.followingId, row.id)))
      .limit(1)
    isFollowing = Boolean(f)
  }

  return {
    id: row.id,
    name: row.name,
    username: row.username ?? '',
    image: row.image ?? null,
    bio: row.bio ?? null,
    role: row.role,
    createdAt: row.createdAt.toISOString(),
    postCount: s.postCount,
    totalUpvotes: s.totalUpvotes,
    followerCount: s.followerCount,
    followingCount: s.followingCount,
    isFollowing,
    isOwnProfile: viewer?.id === row.id,
  }
}

export async function updateProfileImpl(
  headers: Headers,
  input: { name?: string; username?: string; bio?: string; image?: string },
): Promise<CurrentUserOut> {
  const user = await requireUser(headers)
  const patch: Partial<{ name: string; username: string; bio: string | null; image: string | null }> = {}
  if (input.name !== undefined) patch.name = input.name
  if (input.username !== undefined && input.username !== user.username) {
    const taken = await db.query.user.findFirst({
      where: eq(userTable.username, input.username),
      columns: { id: true },
    })
    if (taken && taken.id !== user.id) throw new Error('USERNAME_TAKEN')
    patch.username = input.username
  }
  if (input.bio !== undefined) patch.bio = input.bio || null
  if (input.image !== undefined) patch.image = input.image || null

  const [updated] = await db
    .update(userTable)
    .set(patch)
    .where(eq(userTable.id, user.id))
    .returning()
  return toCurrentUser({
    id: updated!.id,
    name: updated!.name,
    email: updated!.email,
    username: updated!.username ?? '',
    image: updated!.image ?? null,
    bio: updated!.bio ?? null,
    role: updated!.role as CurrentUserOut['role'],
    banned: updated!.banned,
    createdAt: updated!.createdAt,
  })
}

export async function getLeaderboardImpl(headers: Headers, limit = 50): Promise<CreatorOut[]> {
  const viewer = await getSessionUser(headers).catch(() => null)
  const grouped = await db
    .select({
      authorId: posts.authorId,
      totalUpvotes: sql<number>`coalesce(sum(${posts.upvotes}), 0)::int`,
    })
    .from(posts)
    .where(and(eq(posts.status, 'PUBLISHED'), isNull(posts.deletedAt)))
    .groupBy(posts.authorId)
    .orderBy(sql`coalesce(sum(${posts.upvotes}), 0) desc`)
    .limit(limit)

  const ids = grouped.map((g) => g.authorId)
  if (!ids.length) return []
  const rows = await db.select().from(userTable).where(inArray(userTable.id, ids))
  const stats = await creatorStats(ids)
  const byId = new Map(rows.map((r) => [r.id, r]))
  const totalById = new Map(grouped.map((g) => [g.authorId, Number(g.totalUpvotes)]))

  let followingSet = new Set<string>()
  if (viewer) {
    const f = await db
      .select({ followingId: follows.followingId })
      .from(follows)
      .where(eq(follows.followerId, viewer.id))
    followingSet = new Set(f.map((x) => x.followingId))
  }

  return ids
    .map((id) => byId.get(id))
    .filter(Boolean)
    .map((r: any) => ({
      id: r.id,
      name: r.name,
      username: r.username ?? '',
      image: r.image ?? null,
      bio: r.bio ?? null,
      role: r.role,
      createdAt: r.createdAt.toISOString(),
      postCount: stats.get(r.id)?.postCount ?? 0,
      totalUpvotes: totalById.get(r.id) ?? stats.get(r.id)?.totalUpvotes ?? 0,
      followerCount: stats.get(r.id)?.followerCount ?? 0,
      isFollowing: followingSet.has(r.id),
    }))
}

export async function getPopularCreatorsImpl(headers: Headers, limit = 5): Promise<CreatorOut[]> {
  const viewer = await getSessionUser(headers).catch(() => null)
  const grouped = await db
    .select({ followingId: follows.followingId, c: sql<number>`count(*)::int` })
    .from(follows)
    .groupBy(follows.followingId)
    .orderBy(sql`count(*) desc`)
    .limit(limit)

  const ids = grouped.map((g) => g.followingId)
  if (!ids.length) {
    // Fall back to newest creators so the rail is never empty on a fresh install.
    const newest = await db
      .select()
      .from(userTable)
      .where(sql`${userTable.username} is not null`)
      .orderBy(desc(userTable.createdAt))
      .limit(limit)
    return newest.map((r) => ({
      id: r.id,
      name: r.name,
      username: r.username ?? '',
      image: r.image ?? null,
      bio: r.bio ?? null,
      role: r.role,
      createdAt: r.createdAt.toISOString(),
      postCount: 0,
      totalUpvotes: 0,
      followerCount: 0,
      isFollowing: false,
    }))
  }

  const rows = await db.select().from(userTable).where(inArray(userTable.id, ids))
  const stats = await creatorStats(ids)
  const byId = new Map(rows.map((r) => [r.id, r]))
  let followingSet = new Set<string>()
  if (viewer) {
    const f = await db
      .select({ followingId: follows.followingId })
      .from(follows)
      .where(eq(follows.followerId, viewer.id))
    followingSet = new Set(f.map((x) => x.followingId))
  }

  return ids
    .map((id) => byId.get(id))
    .filter(Boolean)
    .map((r: any) => ({
      id: r.id,
      name: r.name,
      username: r.username ?? '',
      image: r.image ?? null,
      bio: r.bio ?? null,
      role: r.role,
      createdAt: r.createdAt.toISOString(),
      postCount: stats.get(r.id)?.postCount ?? 0,
      totalUpvotes: stats.get(r.id)?.totalUpvotes ?? 0,
      followerCount: stats.get(r.id)?.followerCount ?? 0,
      isFollowing: followingSet.has(r.id),
    }))
}

export async function getListCategoriesImpl(): Promise<(CategoryOut & { postCount: number })[]> {
  const cats = await db.select().from(categories).orderBy(asc(categories.sortOrder), asc(categories.name))
  if (!cats.length) return []
  const { templates } = await import('#/db/schema/templates')
  const counts = await db
    .select({ categoryId: templates.categoryId, c: sql<number>`count(*)::int` })
    .from(templates)
    .where(eq(templates.isActive, true))
    .groupBy(templates.categoryId)
  const map = new Map(counts.map((c) => [c.categoryId, Number(c.c)]))
  return cats.map((c) => ({
    id: c.id,
    name: c.name,
    slug: c.slug,
    description: c.description ?? null,
    icon: c.icon ?? null,
    color: c.color ?? null,
    // Template count in this category (field kept as postCount for UI compatibility)
    postCount: map.get(c.id) ?? 0,
  }))
}

export async function getTrendingTagsImpl(limit = 15): Promise<(TagOut & { postCount: number })[]> {
  const grouped = await db
    .select({ tagId: postTags.tagId, c: sql<number>`count(*)::int` })
    .from(postTags)
    .innerJoin(posts, and(eq(postTags.postId, posts.id), eq(posts.status, 'PUBLISHED'), isNull(posts.deletedAt)))
    .groupBy(postTags.tagId)
    .orderBy(sql`count(*) desc`)
    .limit(limit)
  if (!grouped.length) return []
  const ids = grouped.map((g) => g.tagId)
  const rows = await db.select().from(tags).where(inArray(tags.id, ids))
  const byId = new Map(rows.map((r) => [r.id, r]))
  const countById = new Map(grouped.map((g) => [g.tagId, Number(g.c)]))
  return ids
    .map((id) => byId.get(id))
    .filter(Boolean)
    .map((r: any) => ({ id: r.id, name: r.name, slug: r.slug, postCount: countById.get(r.id) ?? 0 }))
}

export async function getFollowingListImpl(headers: Headers): Promise<CreatorOut[]> {
  const user = await requireUser(headers)
  const rows = await db
    .select({ followingId: follows.followingId })
    .from(follows)
    .where(eq(follows.followerId, user.id))
    .orderBy(desc(follows.createdAt))
  const ids = rows.map((r) => r.followingId)
  if (!ids.length) return []
  const users = await db.select().from(userTable).where(inArray(userTable.id, ids))
  const stats = await creatorStats(ids)
  const byId = new Map(users.map((r) => [r.id, r]))
  return ids
    .map((id) => byId.get(id))
    .filter(Boolean)
    .map((r: any) => ({
      id: r.id,
      name: r.name,
      username: r.username ?? '',
      image: r.image ?? null,
      bio: r.bio ?? null,
      role: r.role,
      createdAt: r.createdAt.toISOString(),
      postCount: stats.get(r.id)?.postCount ?? 0,
      totalUpvotes: stats.get(r.id)?.totalUpvotes ?? 0,
      followerCount: stats.get(r.id)?.followerCount ?? 0,
      isFollowing: true,
    }))
}

export async function getNotificationsImpl(
  headers: Headers,
): Promise<{ items: NotificationOut[]; unreadCount: number }> {
  const user = await requireUser(headers)
  const rows: any[] = await db.query.notifications.findMany({
    where: eq(notifications.userId, user.id),
    with: {
      actor: { columns: { id: true, name: true, username: true, image: true, role: true } },
      post: { columns: { id: true, slug: true, title: true } },
    },
    orderBy: [desc(notifications.createdAt)],
    limit: 50,
  })

  const [unread] = await db
    .select({ c: sql<number>`count(*)::int` })
    .from(notifications)
    .where(and(eq(notifications.userId, user.id), isNull(notifications.readAt)))

  return {
    unreadCount: Number(unread?.c ?? 0),
    items: rows.map((r) => ({
      id: r.id,
      type: r.type,
      message: r.message ?? null,
      readAt: r.readAt ? new Date(r.readAt).toISOString() : null,
      createdAt: new Date(r.createdAt).toISOString(),
      actor: r.actor
        ? {
            id: r.actor.id,
            name: r.actor.name,
            username: r.actor.username ?? '',
            image: r.actor.image ?? null,
            role: r.actor.role,
          }
        : null,
      post: r.post ? { id: r.post.id, slug: r.post.slug, title: r.post.title } : null,
    })),
  }
}

export async function markNotificationsImpl(
  headers: Headers,
  input: { all?: boolean; notificationId?: string },
): Promise<{ ok: boolean }> {
  const user = await requireUser(headers)
  if (input.notificationId) {
    await db
      .update(notifications)
      .set({ readAt: new Date() })
      .where(and(eq(notifications.id, input.notificationId), eq(notifications.userId, user.id)))
  } else {
    await db
      .update(notifications)
      .set({ readAt: new Date() })
      .where(and(eq(notifications.userId, user.id), isNull(notifications.readAt)))
  }
  return { ok: true }
}

/** User search helper used by search.server.ts */
export async function searchUsersImpl(query: string, limit = 20) {
  const rows = await db
    .select()
    .from(userTable)
    .where(
      and(
        sql`${userTable.username} is not null`,
        eq(userTable.banned, false),
        query
          ? or(
              ilike(userTable.username, `%${query}%`),
              ilike(userTable.name, `%${query}%`),
            )
          : undefined,
      ),
    )
    .orderBy(desc(userTable.createdAt))
    .limit(limit)
  return rows
}
