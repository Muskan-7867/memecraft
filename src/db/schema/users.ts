/**
 * User profile domain types. The physical `user` table lives in auth.ts
 * (Better Auth foundation — not duplicated); this module re-exports it with
 * MemeCraft-specific types and helpers.
 */
export { user } from './auth'
import type { user } from './auth'

export type UserRow = typeof user.$inferSelect
export type NewUser = typeof user.$inferInsert
export type Role = UserRow['role']
