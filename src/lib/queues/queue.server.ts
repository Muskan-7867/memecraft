/**
 * BullMQ queues (Redis). Everything here is optional: when REDIS_URL is unset
 * or Redis is unreachable, enqueue calls become no-ops and the corresponding
 * work runs inline via the same handler functions (see workers/).
 */

export const QUEUE_NAMES = {
  trending: 'memecraft-trending',
  media: 'memecraft-media',
  ingestion: 'memecraft-ingestion',
} as const

let connection: any = null
let queues: Record<string, any> = {}

async function getConnection() {
  if (connection) return connection
  const url = process.env.REDIS_URL
  if (!url) return null
  try {
    const { default: Redis } = await import('ioredis')
    connection = new Redis(url, { maxRetriesPerRequest: null, connectTimeout: 2000 })
    connection.on('error', () => {})
    return connection
  } catch {
    return null
  }
}

export async function enqueue(queueName: string, jobName: string, data: Record<string, unknown>) {
  try {
    const conn = await getConnection()
    if (!conn) return false
    if (!queues[queueName]) {
      const { Queue } = await import('bullmq')
      queues[queueName] = new Queue(queueName, { connection: conn })
    }
    await queues[queueName].add(jobName, data)
    return true
  } catch {
    return false
  }
}

export async function createWorkerJobsConnection() {
  return getConnection()
}
