import 'dotenv/config'
import { Queue } from 'bullmq'
import Redis from 'ioredis'
import { QUEUE_NAMES } from '../src/lib/queues/queue.server'
import { closeDb } from '../src/db'
import { startMediaWorker } from './media.worker'
import { startIngestionWorker } from './ingestion.worker'
import { startTrendingWorker } from './trending.worker'
import { runCleanup } from './cleanup.worker'

async function main() {
  const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379'
  const connection = new Redis(redisUrl, { maxRetriesPerRequest: null })

  const workers = [
    startMediaWorker(connection),
    startIngestionWorker(connection),
    startTrendingWorker(connection),
  ]

  const trendingQueue = new Queue(QUEUE_NAMES.trending, { connection })
  const ingestionQueue = new Queue(QUEUE_NAMES.ingestion, { connection })

  await trendingQueue.upsertJobScheduler(
    'recompute-trending-every-5m',
    { every: 5 * 60_000 },
    { name: 'recompute-trending', data: {} },
  )

  await ingestionQueue.upsertJobScheduler(
    'warm-providers-every-30m',
    { every: 30 * 60_000 },
    { name: 'sync-all', data: {} },
  )

  const cleanupTimer = setInterval(() => {
    void runCleanup(30).catch((err) => console.error('[cleanup.worker] error:', err))
  }, 6 * 60 * 60_000)

  console.info('[workers] MemeVerse background workers started.')

  const shutdown = async () => {
    clearInterval(cleanupTimer)
    await Promise.all(workers.map((w) => w.close()))
    await trendingQueue.close()
    await ingestionQueue.close()
    await connection.quit()
    await closeDb().catch(() => {})
    process.exit(0)
  }

  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)
}

main().catch((err) => {
  console.error('[workers] Fatal error:', err)
  process.exit(1)
})
