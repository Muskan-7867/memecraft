import { Worker } from 'bullmq'
import { and, desc, eq, isNull } from 'drizzle-orm'
import { db } from '../src/db'
import { posts } from '../src/db/schema/posts'
import { computeScores } from '../src/lib/trending'
import { QUEUE_NAMES } from '../src/lib/queues/queue.server'

export async function recomputeTrendingBatch(limit = 500) {
  const rows = await db
    .select({
      id: posts.id,
      upvotes: posts.upvotes,
      downvotes: posts.downvotes,
      commentCount: posts.commentCount,
      shareCount: posts.shareCount,
      qualifiedViews: posts.qualifiedViews,
      publishedAt: posts.publishedAt,
      createdAt: posts.createdAt,
    })
    .from(posts)
    .where(and(eq(posts.status, 'PUBLISHED'), isNull(posts.deletedAt)))
    .orderBy(desc(posts.createdAt))
    .limit(limit)

  const now = new Date()
  for (const row of rows) {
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
    await db
      .update(posts)
      .set({ trendingScore: scores.trendingScore, hotScore: scores.hotScore })
      .where(eq(posts.id, row.id))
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
