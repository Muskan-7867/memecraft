import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import {
  adminPostActionSchema,
  adminReportActionSchema,
  adminUserActionSchema,
  categoryInputSchema,
} from '#/lib/validations/index'

async function headers(): Promise<Headers> {
  const { getRequest } = await import('@tanstack/react-start/server')
  return getRequest().headers
}

export const getAdminStats = createServerFn({ method: 'GET' }).handler(async () => {
  const m = await import('#/lib/server/admin.server')
  return m.getAdminStatsImpl(await headers())
})

export const listAdminPosts = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      status: z.string().optional(),
      q: z.string().optional(),
      limit: z.number().int().min(1).max(100).default(30),
      offset: z.number().int().min(0).default(0),
    }),
  )
  .handler(async ({ data }) => {
    const m = await import('#/lib/server/admin.server')
    return m.listAdminPostsImpl(await headers(), data)
  })

export const actOnPost = createServerFn({ method: 'POST' })
  .validator(adminPostActionSchema)
  .handler(async ({ data }) => {
    const m = await import('#/lib/server/admin.server')
    return m.actOnPostImpl(await headers(), data)
  })

export const listAdminUsers = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      q: z.string().optional(),
      limit: z.number().int().min(1).max(100).default(30),
      offset: z.number().int().min(0).default(0),
    }),
  )
  .handler(async ({ data }) => {
    const m = await import('#/lib/server/admin.server')
    return m.listAdminUsersImpl(await headers(), data)
  })

export const actOnUser = createServerFn({ method: 'POST' })
  .validator(adminUserActionSchema)
  .handler(async ({ data }) => {
    const m = await import('#/lib/server/admin.server')
    return m.actOnUserImpl(await headers(), data)
  })

export const listReports = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      status: z.string().optional(),
      limit: z.number().int().min(1).max(100).default(30),
      offset: z.number().int().min(0).default(0),
    }),
  )
  .handler(async ({ data }) => {
    const m = await import('#/lib/server/admin.server')
    return m.listReportsImpl(await headers(), data)
  })

export const actOnReport = createServerFn({ method: 'POST' })
  .validator(adminReportActionSchema)
  .handler(async ({ data }) => {
    const m = await import('#/lib/server/admin.server')
    return m.actOnReportImpl(await headers(), data)
  })

export const createCategory = createServerFn({ method: 'POST' })
  .validator(categoryInputSchema)
  .handler(async ({ data }) => {
    const m = await import('#/lib/server/admin.server')
    return m.createCategoryImpl(await headers(), data)
  })

export const updateCategory = createServerFn({ method: 'POST' })
  .validator(categoryInputSchema.extend({ id: z.string().min(1) }))
  .handler(async ({ data }) => {
    const m = await import('#/lib/server/admin.server')
    return m.updateCategoryImpl(await headers(), data)
  })

export const deleteCategory = createServerFn({ method: 'POST' })
  .validator(z.object({ id: z.string().min(1) }))
  .handler(async ({ data }) => {
    const m = await import('#/lib/server/admin.server')
    return m.deleteCategoryImpl(await headers(), data.id)
  })

export const getPlatformSettings = createServerFn({ method: 'GET' }).handler(async () => {
  const m = await import('#/lib/server/admin.server')
  return m.getPlatformSettingsImpl(await headers())
})

export const getAnalytics = createServerFn({ method: 'GET' }).handler(async () => {
  const m = await import('#/lib/server/admin.server')
  return m.getAnalyticsImpl(await headers())
})

// --- Template administration -------------------------------------------------

export const listAdminTemplates = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      q: z.string().optional(),
      source: z.string().optional(),
      limit: z.number().int().min(1).max(100).default(30),
      offset: z.number().int().min(0).default(0),
    }),
  )
  .handler(async ({ data }) => {
    const m = await import('#/lib/server/templates.server')
    return m.adminListTemplatesImpl(await headers(), data)
  })

export const createAdminTemplate = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      name: z.string().trim().min(1).max(120),
      imageUrl: z.string().min(1).max(2048),
      width: z.number().int().positive().optional(),
      height: z.number().int().positive().optional(),
      boxCount: z.number().int().min(0).max(20).default(2),
      categoryId: z.string().uuid().nullable().optional(),
      isFeatured: z.boolean().default(false),
      source: z.string().max(40).default('custom'),
    }),
  )
  .handler(async ({ data }) => {
    const m = await import('#/lib/server/templates.server')
    return m.adminCreateTemplateImpl(await headers(), data)
  })

export const updateAdminTemplate = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      id: z.string().min(1),
      name: z.string().trim().min(1).max(120).optional(),
      imageUrl: z.string().min(1).max(2048).optional(),
      width: z.number().int().positive().nullable().optional(),
      height: z.number().int().positive().nullable().optional(),
      boxCount: z.number().int().min(0).max(20).optional(),
      categoryId: z.string().uuid().nullable().optional(),
      isFeatured: z.boolean().optional(),
      isActive: z.boolean().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const m = await import('#/lib/server/templates.server')
    return m.adminUpdateTemplateImpl(await headers(), data)
  })

export const deleteAdminTemplate = createServerFn({ method: 'POST' })
  .validator(z.object({ id: z.string().min(1) }))
  .handler(async ({ data }) => {
    const m = await import('#/lib/server/templates.server')
    return m.adminDeleteTemplateImpl(await headers(), data.id)
  })

export const getTemplateAnalytics = createServerFn({ method: 'GET' }).handler(async () => {
  const m = await import('#/lib/server/templates.server')
  return m.getTemplateAnalyticsImpl(await headers())
})
