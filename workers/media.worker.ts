import { Worker } from 'bullmq'
import { ObjectId } from 'mongodb'
import { getDb } from '../src/db'
import { mediaCollection } from '../src/db/models'
import { QUEUE_NAMES } from '../src/lib/queues/queue.server'

export function startMediaWorker(connection: any) {
  const worker = new Worker(
    QUEUE_NAMES.media,
    async (job) => {
      const { postId, mediaType } = job.data as { postId?: string; mediaType?: string }
      if (!postId || !ObjectId.isValid(postId)) return
      const db = await getDb()
      const row = await mediaCollection(db).findOne({ postId: new ObjectId(postId) })
      if (!row) return
      console.info(`[media.worker] Verified ${mediaType ?? 'MEDIA'} for post ${postId}`)
    },
    { connection, concurrency: 4 },
  )

  worker.on('failed', (job, err) => {
    console.error(`[media.worker] Job ${job?.id} failed:`, err.message)
  })

  return worker
}
