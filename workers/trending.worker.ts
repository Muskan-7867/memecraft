import { Worker } from 'bullmq'
import { getDb } from '../src/db'
import { postsCollection } from '../src/db/models'
import { computeScores } from '../src/lib/trending'
import { QUEUE_NAMES } from '../src/lib/queues/queue.server'

export async function recomputeTrendingBatch(limit = 500) {
  const db = await getDb()
  const posts = postsCollection(db)
  const rows = await posts
    .find(
      { status: 'PUBLISHED', deletedAt: null },
      {
        projection: {
          upvotes: 1,
          downvotes: 1,
          commentCount: 1,
          shareCount: 1,
          qualifiedViews: 1,
          publishedAt: 1,
          createdAt: 1,
        },
      },
    )
    .sort({ createdAt: -1 })
    .limit(limit)
    .toArray()

  const now = new Date()
  if (rows.length) {
    await posts.bulkWrite(
      rows.map((row) => {
        const scores = computeScores(
          {
            upvotes: row.upvotes,
            downvotes: row.downvotes,
            commentCount: row.commentCount,
            shareCount: row.shareCount,
            qualifiedViews: row.qualifiedViews,
          },
          row.publishedAt,
          row.createdAt,
          now,
        )
        return {
          updateOne: {
            filter: { _id: row._id },
            update: {
              $set: {
                trendingScore: scores.trendingScore,
                hotScore: scores.hotScore,
                updatedAt: now,
              },
            },
          },
        }
      }),
    )
  }
  return rows.length
}

export function startTrendingWorker(connection: any) {
  const worker = new Worker(
    QUEUE_NAMES.trending,
    async () => {
      const count = await recomputeTrendingBatch(500)
      console.info(`[trending.worker] Recomputed scores for ${count} posts`)
    },
    { connection, concurrency: 1 },
  )

  worker.on('failed', (job, err) => {
    console.error(`[trending.worker] Job ${job?.id} failed:`, err.message)
  })

  return worker
}
