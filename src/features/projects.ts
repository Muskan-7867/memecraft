import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'

async function headers(): Promise<Headers> {
  const { getRequest } = await import('@tanstack/react-start/server')
  return getRequest().headers
}

export const saveProject = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      title: z.string().trim().min(1).max(120),
      templateId: z.string().uuid().nullable().optional(),
      imageUrl: z.string().min(1).max(2048),
      canvasJson: z.unknown(),
    }),
  )
  .handler(async ({ data }) => {
    const m = await import('#/lib/server/projects.server')
    return m.saveProjectImpl(await headers(), data as any)
  })

export const listProjects = createServerFn({ method: 'GET' }).handler(async () => {
  const m = await import('#/lib/server/projects.server')
  return m.listProjectsImpl(await headers())
})

export const getProject = createServerFn({ method: 'GET' })
  .validator(z.object({ id: z.string().min(1) }))
  .handler(async ({ data }) => {
    const m = await import('#/lib/server/projects.server')
    return m.getProjectImpl(await headers(), data.id)
  })

export const deleteProject = createServerFn({ method: 'POST' })
  .validator(z.object({ id: z.string().min(1) }))
  .handler(async ({ data }) => {
    const m = await import('#/lib/server/projects.server')
    return m.deleteProjectImpl(await headers(), data.id)
  })
