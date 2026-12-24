import { getDb } from '../src/db'
import { viewEventsCollection } from '../src/db/models'

export async function runCleanup(daysToKeep = 30) {
  const db = await getDb()
  const cutoff = new Date(Date.now() - daysToKeep * 24 * 60 * 60 * 1000)
  await viewEventsCollection(db).deleteMany({ createdAt: { $lt: cutoff } })
  console.info(`[cleanup.worker] Purged view_events older than ${daysToKeep} days`)
}
