import { drizzle } from 'drizzle-orm/node-postgres'
import pg from 'pg'
import * as schema from './schema'

/**
 * Drizzle ORM client (node-postgres driver). Singleton pool so dev HMR and
 * server-function bundles don't open a new pool per import.
 */
declare global {
  // eslint-disable-next-line no-var
  var __memecraftPgPool: pg.Pool | undefined
}

export const pool =
  globalThis.__memecraftPgPool ??
  new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    max: process.env.NODE_ENV === 'production' ? 20 : 10,
  })

if (process.env.NODE_ENV !== 'production') {
  globalThis.__memecraftPgPool = pool
}

export const db = drizzle(pool, { schema })

export type DB = typeof db
export { schema }
