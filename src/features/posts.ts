import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import {
  getFeedSchema,
  paginationSchema,
  recordShareSchema,
  recordViewSchema,
} from '#/lib/validations/index'

async function headers(): Promise<Headers> {
  const { getRequest } = await import('@tanstack/react-start/server')
  return getRequest().headers
}

export const getFeed = createServerFn({ method: 'GET' })
  .validator(getFeedSchema)
  .handler(async ({ data }) => {
    const m = await import('#/lib/server/feeds.server')
    return m.getFeedImpl(await headers(), data)
  })

export const getPostBySlug = createServerFn({ method: 'GET' })
  .validator(z.object({ slug: z.string().min(1) }))
  .handler(async ({ data }) => {
    const m = await import('#/lib/server/feeds.server')
    return m.getPostBySlugImpl(await headers(), data.slug)
  })

export const getRelatedPosts = createServerFn({ method: 'GET' })
  .validator(z.object({ postId: z.string().min(1) }))
  .handler(async ({ data }) => {
    const m = await import('#/lib/server/feeds.server')
    return m.getRelatedPostsImpl(await headers(), data.postId)
  })

export const getBookmarks = createServerFn({ method: 'GET' })
  .validator(paginationSchema.partial())
  .handler(async ({ data }) => {
    const m = await import('#/lib/server/feeds.server')
    return m.getBookmarksImpl(await headers(), data.cursor, data.limit ?? 20)
  })

export const getMyPosts = createServerFn({ method: 'GET' })
  .validator(paginationSchema.partial())
  .handler(async ({ data }) => {
    const m = await import('#/lib/server/feeds.server')
    return m.getMyPostsImpl(await headers(), data.cursor, data.limit ?? 20)
  })

export const recordView = createServerFn({ method: 'POST' })
  .validator(recordViewSchema)
  .handler(async ({ data }) => {
    const m = await import('#/lib/server/social.server')
    return m.recordViewImpl(await headers(), data.postId)
  })

export const recordShare = createServerFn({ method: 'POST' })
  .validator(recordShareSchema)
  .handler(async ({ data }) => {
    const m = await import('#/lib/server/social.server')
    return m.recordShareImpl(await headers(), data.postId)
  })

export const deleteMyPost = createServerFn({ method: 'POST' })
  .validator(z.object({ postId: z.string().min(1) }))
  .handler(async ({ data }) => {
    const m = await import('#/lib/server/social.server')
    return m.deleteMyPostImpl(await headers(), data.postId)
  })
