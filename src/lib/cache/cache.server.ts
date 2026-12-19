/**
 * Tiny cache abstraction: Redis when REDIS_URL is set (best-effort), otherwise
 * an in-memory TTL map. Provider responses and hot reads go through here so
 * the app keeps working when Redis is unavailable.
 */

type Entry = { value: unknown; expiresAt: number }

const memory = new Map<string, Entry>()

let redisClient: any = null
let redisTried = false

async function getRedis(): Promise<any | null> {
  if (redisTried) return redisClient
  redisTried = true
  const url = process.env.REDIS_URL
  if (!url) return null
  try {
    const { default: Redis } = await import('ioredis')
    redisClient = new Redis(url, { lazyConnect: true, maxRetriesPerRequest: 1, connectTimeout: 1500 })
    redisClient.on('error', () => {
      /* cache is best-effort; fall back to memory */
    })
    await redisClient.connect()
    return redisClient
  } catch {
    redisClient = null
    return null
  }
}

export async function cacheGet<T>(key: string): Promise<T | null> {
  try {
    const redis = await getRedis()
    if (redis) {
      const raw = await redis.get(key)
      if (raw) return JSON.parse(raw) as T
      return null
    }
  } catch {
    /* fall through to memory */
  }
  const hit = memory.get(key)
  if (!hit) return null
  if (hit.expiresAt < Date.now()) {
    memory.delete(key)
    return null
  }
  return hit.value as T
}

export async function cacheSet(key: string, value: unknown, ttlSeconds: number): Promise<void> {
  try {
    const redis = await getRedis()
    if (redis) {
      await redis.set(key, JSON.stringify(value), 'EX', ttlSeconds)
      return
    }
  } catch {
    /* fall through */
  }
  memory.set(key, { value, expiresAt: Date.now() + ttlSeconds * 1000 })
}
