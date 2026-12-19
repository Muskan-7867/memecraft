import { Worker } from 'bullmq'
import { eq } from 'drizzle-orm'
import { db } from '../src/db'
import { media } from '../src/db/schema/media'
import { QUEUE_NAMES } from '../src/lib/queues/queue.server'

export function startMediaWorker(connection: any) {
  const worker = new Worker(
    QUEUE_NAMES.media,
    async (job) => {
      const { postId, mediaType } = job.data as { postId?: string; mediaType?: string }
      if (!postId) return
      const rows = await db.select().from(media).where(eq(media.postId, postId)).limit(1)
      if (!rows.length) return
      console.info(`[media.worker] Verified ${mediaType ?? 'MEDIA'} for post ${postId}`)
    },
    { connection, concurrency: 4 },
  )

  worker.on('failed', (job, err) => {
    console.error(`[media.worker] Job ${job?.id} failed:`, err.message)
  })

  return worker
}
