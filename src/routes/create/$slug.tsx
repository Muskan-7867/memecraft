import { useEffect, useRef } from 'react'
import { createFileRoute, notFound } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { z } from 'zod'
import { MemeEditor } from '#/components/editor/MemeEditor'
import { APP_NAME, APP_URL } from '#/lib/config'
import { getTemplateBySlug, recordTemplateUse } from '#/features/templates'
import { getProject } from '#/features/projects'

const FONT_LINKS = [
  {
    rel: 'stylesheet',
    href: 'https://fonts.googleapis.com/css2?family=Anton&family=Archivo+Black&family=Bebas+Neue&family=Oswald:wght@500;700&display=swap',
  },
] as const

export const Route = createFileRoute('/create/$slug')({
  validateSearch: z.object({
    project: z.string().optional(),
  }),
  loaderDeps: ({ search }) => ({ project: search.project }),
  loader: async ({ params, deps }) => {
    const template = await getTemplateBySlug({ data: { slug: params.slug } })
    if (!template) throw notFound()
    let project: Awaited<ReturnType<typeof getProject>> = null
    if (deps.project) {
      try {
        project = await getProject({ data: { id: deps.project } })
      } catch {
        project = null
      }
    }
    return { template, project }
  },
  head: ({ loaderData, params }) => {
    const t = loaderData?.template
    const title = t ? `Make a ${t.name} Meme | ${APP_NAME}` : 'Meme Editor | ' + APP_NAME
    const description = t
      ? `Customize the ${t.name} meme template in the free editor — add text top and bottom, style it, and download your meme as PNG or JPG.`
      : 'Create a meme in the free MemeCraft editor.'
    const canonical = `${APP_URL.replace(/\/$/, '')}/create/${params.slug}`
    return {
      meta: [
        { title },
        { name: 'description', content: description },
        { property: 'og:title', content: title },
        { property: 'og:description', content: description },
        ...(t ? [{ property: 'og:image', content: t.imageUrl }] : []),
        { name: 'twitter:card', content: 'summary_large_image' },
      ],
      links: [{ rel: 'canonical', href: canonical }, ...FONT_LINKS],
    }
  },
  component: TemplateEditor,
})

function TemplateEditor() {
  const { slug } = Route.useParams()
  const loaderData = Route.useLoaderData()
  const recordedRef = useRef(false)

  const query = useQuery({
    queryKey: ['template', slug],
    queryFn: () => getTemplateBySlug({ data: { slug } }),
    initialData: loaderData.template ?? undefined,
    staleTime: 60_000,
  })
  const template = query.data ?? loaderData.template

  // Count real editor usage (drives Popular/Trending rankings) once per mount.
  useEffect(() => {
    if (recordedRef.current || !template?.slug) return
    recordedRef.current = true
    void recordTemplateUse({ data: { slug: template.slug } }).catch(() => {})
  }, [template?.slug])

  if (!template) {
    return (
      <div className="flex h-[60vh] items-center justify-center" aria-busy="true">
        <div className="h-64 w-full max-w-2xl animate-pulse rounded-3xl bg-zinc-200/70 dark:bg-zinc-800/70" />
      </div>
    )
  }

  return (
    <MemeEditor
      template={template}
      projectJson={loaderData.project?.canvasJson ?? null}
      projectTitle={loaderData.project?.title}
      projectId={loaderData.project?.id}
    />
  )
}
