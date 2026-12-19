import { eq } from 'drizzle-orm'
import { auth } from '#/lib/auth/auth.server'
import { db } from '#/db/index'
import { user as userTable } from '#/db/schema/auth'
import type { CurrentUserOut } from '#/lib/types'

export type SessionUser = {
  id: string
  name: string
  email: string
  username: string
  image: string | null
  bio: string | null
  role: 'USER' | 'MODERATOR' | 'ADMIN'
  banned: boolean
  createdAt: Date
}

type UserRow = typeof userTable.$inferSelect

function toSessionUser(u: UserRow): SessionUser {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    username: u.username ?? '',
    image: u.image ?? null,
    bio: u.bio ?? null,
    role: (u.role ?? 'USER') as SessionUser['role'],
    banned: Boolean(u.banned),
    createdAt: u.createdAt,
  }
}

/**
 * Resolve the current user from request headers. Always reads the fresh DB
 * row so role/ban changes apply immediately — the session cookie cache is
 * never the source of truth for authorization.
 */
export async function getSessionUser(headers: Headers): Promise<SessionUser | null> {
  try {
    const result: any = await auth.api.getSession({ headers })
    const userId = result?.user?.id
    if (!userId) return null

    const dbUser = await db.query.user.findFirst({
      where: eq(userTable.id, userId),
    })
    if (!dbUser || dbUser.banned) return null

    // Backfill username for OAuth users who signed up without one.
    if (!dbUser.username) {
      const base =
        (dbUser.email.split('@')[0] || 'user').toLowerCase().replace(/[^a-z0-9_]/g, '') || 'user'
      let candidate = base
      let n = 1
      while (await db.query.user.findFirst({ where: eq(userTable.username, candidate), columns: { id: true } })) {
        candidate = `${base}${++n}`
      }
      const [updated] = await db
        .update(userTable)
        .set({ username: candidate })
        .where(eq(userTable.id, dbUser.id))
        .returning()
      return toSessionUser(updated!)
    }

    return toSessionUser(dbUser)
  } catch {
    return null
  }
}

export function toCurrentUser(u: SessionUser): CurrentUserOut {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    username: u.username,
    image: u.image,
    bio: u.bio,
    role: u.role,
    createdAt: u.createdAt.toISOString(),
  }
}

export async function requireUser(headers: Headers): Promise<SessionUser> {
  const user = await getSessionUser(headers)
  if (!user) throw new Error('UNAUTHENTICATED')
  return user
}

const ROLE_RANK: Record<string, number> = { USER: 0, MODERATOR: 1, ADMIN: 2 }

export async function requireRole(
  headers: Headers,
  minRole: 'MODERATOR' | 'ADMIN',
): Promise<SessionUser> {
  const user = await requireUser(headers)
  if (ROLE_RANK[user.role] < ROLE_RANK[minRole]) throw new Error('FORBIDDEN')
  return user
}

export function clientIp(headers: Headers): string {
  const fwd = headers.get('x-forwarded-for')
  if (fwd) return fwd.split(',')[0]!.trim()
  return headers.get('x-real-ip') || 'unknown'
}
