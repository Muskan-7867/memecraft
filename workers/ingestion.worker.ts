import { Worker } from 'bullmq'
import {
  fetchImgflipTemplates,
  fetchGiphyTrending,
  fetchMemeApiMemes,
  giphyConfigured,
} from '../src/lib/providers/providers.server'
import { QUEUE_NAMES } from '../src/lib/queues/queue.server'

export function startIngestionWorker(connection: any) {
  const worker = new Worker(
    QUEUE_NAMES.ingestion,
    async (job) => {
      if (job.name === 'sync-imgflip' || job.name === 'sync-all') {
        const templates = await fetchImgflipTemplates()
        console.info(`[ingestion.worker] Warmed Imgflip templates: ${templates.length}`)
      }
      if (job.name === 'sync-meme-api' || job.name === 'sync-all') {
        const redditMemes = await fetchMemeApiMemes({ count: 20 })
        console.info(`[ingestion.worker] Warmed Meme API (Reddit) memes: ${redditMemes.length}`)
      }
      if ((job.name === 'sync-giphy' || job.name === 'sync-all') && giphyConfigured()) {
        const gifs = await fetchGiphyTrending(24)
        console.info(`[ingestion.worker] Warmed GIPHY trending: ${gifs.length}`)
      }
    },
    { connection, concurrency: 2 },
  )

  worker.on('failed', (job, err) => {
    console.error(`[ingestion.worker] Job ${job?.id} failed:`, err.message)
  })

  return worker
}
