import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'

async function headers(): Promise<Headers> {
  const { getRequest } = await import('@tanstack/react-start/server')
  return getRequest().headers
}

export const getImgflipTemplates = createServerFn({ method: 'GET' }).handler(async () => {
  const m = await import('#/lib/providers/providers.server')
  const items = await m.fetchImgflipTemplates()
  return items.slice(0, 200)
})

export const getGifs = createServerFn({ method: 'GET' })
  .validator(z.object({ q: z.string().max(120).optional(), limit: z.number().int().min(1).max(50).default(24) }))
  .handler(async ({ data }) => {
    const m = await import('#/lib/providers/providers.server')
    if (!m.giphyConfigured()) {
      return { configured: false, items: [] as Awaited<ReturnType<typeof m.fetchGiphyTrending>> }
    }
    const items = data.q ? await m.searchGiphy(data.q, data.limit) : await m.fetchGiphyTrending(data.limit)
    return { configured: true, items }
  })

export const getRedditMemes = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      subreddit: z
        .string()
        .max(40)
        .regex(/^[a-zA-Z0-9_]*$/)
        .optional(),
      count: z.number().int().min(1).max(50).default(12),
    }),
  )
  .handler(async ({ data }) => {
    const m = await import('#/lib/providers/providers.server')
    return m.fetchMemeApiMemes({ subreddit: data.subreddit, count: data.count })
  })

export const getMemesByCategory = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      category: z.string().min(1).max(60),
      count: z.number().int().min(1).max(50).default(12),
    }),
  )
  .handler(async ({ data }) => {
    const m = await import('#/lib/providers/providers.server')
    return m.fetchMemesByCategory(data.category, data.count)
  })

export const getProviderStatus = createServerFn({ method: 'GET' }).handler(async () => {
  const { requireRole } = await import('#/lib/server/session.server')
  await requireRole(await headers(), 'MODERATOR')
  const m = await import('#/lib/providers/providers.server')
  return m.providerStatus()
})

/**
 * Presigned direct-upload URL (R2). Returns { presignedUrl: null } when the
 * platform is using local storage — clients then POST to /api/upload.
 */
export const getPresignedUploadUrl = createServerFn({ method: 'POST' })
  .validator(z.object({ mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4']) }))
  .handler(async ({ data }) => {
    const { requireUser } = await import('#/lib/server/session.server')
    await requireUser(await headers())
    const s = await import('#/lib/storage/storage.server')
    if (!s.r2Configured()) return { presignedUrl: null as string | null, key: null as string | null }
    const key = `posts/pending/${crypto.randomUUID()}`
    const url = await s.createPresignedPutUrl(key, data.mimeType)
    return { presignedUrl: url, key }
  })
