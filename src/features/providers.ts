import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'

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
