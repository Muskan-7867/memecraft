import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'

async function headers(): Promise<Headers> {
  const { getRequest } = await import('@tanstack/react-start/server')
  return getRequest().headers
}

const listTemplatesSchema = z.object({
  q: z.string().max(120).optional(),
  categorySlug: z.string().max(80).optional(),
  sort: z.enum(['popular', 'newest', 'trending']).default('popular'),
  limit: z.number().int().min(1).max(60).default(24),
  offset: z.number().int().min(0).default(0),
  featuredOnly: z.boolean().optional(),
})

export const listTemplates = createServerFn({ method: 'GET' })
  .validator(listTemplatesSchema)
  .handler(async ({ data }) => {
    const m = await import('#/lib/server/templates.server')
    return m.listTemplatesImpl(await headers(), data)
  })

export const getTemplateBySlug = createServerFn({ method: 'GET' })
  .validator(z.object({ slug: z.string().min(1) }))
  .handler(async ({ data }) => {
    const m = await import('#/lib/server/templates.server')
    return m.getTemplateBySlugImpl(await headers(), data.slug)
  })

export const getRelatedTemplates = createServerFn({ method: 'GET' })
  .validator(z.object({ templateId: z.string().min(1), limit: z.number().int().min(1).max(24).default(8) }))
  .handler(async ({ data }) => {
    const m = await import('#/lib/server/templates.server')
    return m.getRelatedTemplatesImpl(await headers(), data.templateId, data.limit)
  })

export const getHomeSections = createServerFn({ method: 'GET' }).handler(async () => {
  const m = await import('#/lib/server/templates.server')
  return m.getHomeSectionsImpl(await headers())
})

export const recordTemplateView = createServerFn({ method: 'POST' })
  .validator(z.object({ slug: z.string().min(1) }))
  .handler(async ({ data }) => {
    const m = await import('#/lib/server/templates.server')
    return m.recordTemplateViewImpl(data.slug)
  })

export const recordTemplateUse = createServerFn({ method: 'POST' })
  .validator(z.object({ slug: z.string().min(1) }))
  .handler(async ({ data }) => {
    const m = await import('#/lib/server/templates.server')
    return m.recordTemplateUseImpl(data.slug)
  })

export const toggleFavorite = createServerFn({ method: 'POST' })
  .validator(z.object({ templateId: z.string().min(1) }))
  .handler(async ({ data }) => {
    const m = await import('#/lib/server/templates.server')
    return m.toggleFavoriteImpl(await headers(), data.templateId)
  })

export const listFavorites = createServerFn({ method: 'GET' }).handler(async () => {
  const m = await import('#/lib/server/templates.server')
  return m.listFavoritesImpl(await headers())
})

export const syncImgflipTemplates = createServerFn({ method: 'POST' }).handler(async () => {
  const m = await import('#/lib/server/templates.server')
  return m.syncImgflipImpl(await headers())
})
