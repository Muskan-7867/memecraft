import { lt } from 'drizzle-orm'
import { db } from '../src/db'
import { viewEvents } from '../src/db/schema/views'

export async function runCleanup(daysToKeep = 30) {
  const cutoff = new Date(Date.now() - daysToKeep * 24 * 60 * 60 * 1000)
  await db.delete(viewEvents).where(lt(viewEvents.createdAt, cutoff))
  console.info(`[cleanup.worker] Purged view_events older than ${daysToKeep} days`)
}
