import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import {
  addCommentSchema,
  reportSchema,
  toggleBookmarkSchema,
  toggleFollowSchema,
  voteSchema,
} from '#/lib/validations/index'

async function headers(): Promise<Headers> {
  const { getRequest } = await import('@tanstack/react-start/server')
  return getRequest().headers
}

export const voteOnPost = createServerFn({ method: 'POST' })
  .validator(voteSchema)
  .handler(async ({ data }) => {
    const m = await import('#/lib/server/social.server')
    return m.voteImpl(await headers(), data.postId, data.type)
  })

export const toggleBookmark = createServerFn({ method: 'POST' })
  .validator(toggleBookmarkSchema)
  .handler(async ({ data }) => {
    const m = await import('#/lib/server/social.server')
    return m.toggleBookmarkImpl(await headers(), data.postId)
  })

export const toggleFollow = createServerFn({ method: 'POST' })
  .validator(toggleFollowSchema)
  .handler(async ({ data }) => {
    const m = await import('#/lib/server/social.server')
    return m.toggleFollowImpl(await headers(), data.followingId)
  })

export const listComments = createServerFn({ method: 'GET' })
  .validator(z.object({ postId: z.string().min(1) }))
  .handler(async ({ data }) => {
    const m = await import('#/lib/server/comments.server')
    return m.listCommentsImpl(await headers(), data.postId)
  })

export const addComment = createServerFn({ method: 'POST' })
  .validator(addCommentSchema)
  .handler(async ({ data }) => {
    const m = await import('#/lib/server/comments.server')
    return m.addCommentImpl(await headers(), data)
  })

export const deleteComment = createServerFn({ method: 'POST' })
  .validator(z.object({ commentId: z.string().min(1) }))
  .handler(async ({ data }) => {
    const m = await import('#/lib/server/comments.server')
    return m.deleteCommentImpl(await headers(), data.commentId)
  })

export const createReport = createServerFn({ method: 'POST' })
  .validator(reportSchema)
  .handler(async ({ data }) => {
    const m = await import('#/lib/server/comments.server')
    return m.createReportImpl(await headers(), data)
  })
