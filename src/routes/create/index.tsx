import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { z } from 'zod'
import { MemeEditor } from '#/components/editor/MemeEditor'
import { APP_NAME } from '#/lib/config'
import { getProject } from '#/features/projects'

const FONT_LINKS = [
  {
    rel: 'stylesheet',
    href: 'https://fonts.googleapis.com/css2?family=Anton&family=Archivo+Black&family=Bebas+Neue&family=Oswald:wght@500;700&display=swap',
  },
] as const

export const Route = createFileRoute('/create/')({
  validateSearch: z.object({
    project: z.string().optional(),
  }),
  loaderDeps: ({ search }) => ({ project: search.project }),
  loader: async ({ deps }) => {
    let project: Awaited<ReturnType<typeof getProject>> = null
    if (deps.project) {
      try {
        project = await getProject({ data: { id: deps.project } })
      } catch {
        project = null
      }
    }
    return { project }
  },
  head: () => ({
    meta: [
      { title: `Meme Editor — Create From Blank | ${APP_NAME}` },
      { name: 'description', content: 'Open the free meme editor, upload your own image, add text and stickers, then download your meme as PNG or JPG.' },
      { name: 'robots', content: 'noindex' },
    ],
    links: [...FONT_LINKS],
  }),
  component: BlankCreate,
})

function BlankCreate() {
  const search = Route.useSearch()
  const loaderData = Route.useLoaderData()
  const query = useQuery({
    queryKey: ['project', search.project],
    queryFn: () => getProject({ data: { id: search.project! } }),
    enabled: Boolean(search.project),
    initialData: loaderData.project ?? undefined,
  })
  const project = query.data ?? loaderData.project
  return (
    <MemeEditor
      template={null}
      projectJson={project?.canvasJson ?? null}
      projectTitle={project?.title}
      projectId={project?.id}
    />
  )
}
