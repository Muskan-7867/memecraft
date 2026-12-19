import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import {
  markNotificationsSchema,
  searchSchema,
  updateProfileSchema,
} from '#/lib/validations/index'

async function headers(): Promise<Headers> {
  const { getRequest } = await import('@tanstack/react-start/server')
  return getRequest().headers
}

export const getMe = createServerFn({ method: 'GET' }).handler(async () => {
  const m = await import('#/lib/server/users.server')
  return m.getMeImpl(await headers())
})

export const checkUsername = createServerFn({ method: 'GET' })
  .validator(z.object({ username: z.string().min(3).max(30) }))
  .handler(async ({ data }) => {
    const m = await import('#/lib/server/users.server')
    return m.checkUsernameImpl(data.username)
  })

export const getProfile = createServerFn({ method: 'GET' })
  .validator(z.object({ username: z.string().min(1) }))
  .handler(async ({ data }) => {
    const m = await import('#/lib/server/users.server')
    return m.getProfileImpl(await headers(), data.username)
  })

export const updateProfile = createServerFn({ method: 'POST' })
  .validator(updateProfileSchema)
  .handler(async ({ data }) => {
    const m = await import('#/lib/server/users.server')
    return m.updateProfileImpl(await headers(), data)
  })

export const getLeaderboard = createServerFn({ method: 'GET' })
  .validator(z.object({ limit: z.number().int().min(1).max(100).default(50) }).optional())
  .handler(async ({ data }) => {
    const m = await import('#/lib/server/users.server')
    return m.getLeaderboardImpl(await headers(), data?.limit ?? 50)
  })

export const getPopularCreators = createServerFn({ method: 'GET' })
  .validator(z.object({ limit: z.number().int().min(1).max(20).default(5) }).optional())
  .handler(async ({ data }) => {
    const m = await import('#/lib/server/users.server')
    return m.getPopularCreatorsImpl(await headers(), data?.limit ?? 5)
  })

export const getCategories = createServerFn({ method: 'GET' }).handler(async () => {
  const m = await import('#/lib/server/users.server')
  return m.getListCategoriesImpl()
})

export const getTrendingTags = createServerFn({ method: 'GET' })
  .validator(z.object({ limit: z.number().int().min(1).max(50).default(15) }).optional())
  .handler(async ({ data }) => {
    const m = await import('#/lib/server/users.server')
    return m.getTrendingTagsImpl(data?.limit ?? 15)
  })

export const getFollowingList = createServerFn({ method: 'GET' }).handler(async () => {
  const m = await import('#/lib/server/users.server')
  return m.getFollowingListImpl(await headers())
})

export const getNotifications = createServerFn({ method: 'GET' }).handler(async () => {
  const m = await import('#/lib/server/users.server')
  return m.getNotificationsImpl(await headers())
})

export const markNotifications = createServerFn({ method: 'POST' })
  .validator(markNotificationsSchema)
  .handler(async ({ data }) => {
    const m = await import('#/lib/server/users.server')
    return m.markNotificationsImpl(await headers(), data)
  })

export const searchAll = createServerFn({ method: 'GET' })
  .validator(searchSchema)
  .handler(async ({ data }) => {
    const m = await import('#/lib/server/search.server')
    return m.searchImpl(await headers(), data)
  })
