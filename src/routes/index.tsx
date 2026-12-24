import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { MemeEditor } from '#/components/editor/MemeEditor'
import { DelayedLoader } from '#/components/ui/loader'
import { APP_NAME } from '#/lib/config'
import { getHomeSections } from '#/features/templates'

const FONT_LINKS = [
  {
    rel: 'stylesheet',
    href: 'https://fonts.googleapis.com/css2?family=Anton&family=Archivo+Black&family=Bebas+Neue&family=Oswald:wght@500;700&display=swap',
  },
] as const

/**
 * Homepage = the meme editor workspace itself.
 * The featured template (if any) loads as the default canvas; otherwise the
 * editor opens blank with templates available in the left sidebar.
 */
export const Route = createFileRoute('/')({
  loader: async () => {
    try {
      const sections = await getHomeSections()
      return { template: sections.featured }
    } catch {
      return { template: null }
    }
  },
  head: () => ({
    meta: [
      { title: `${APP_NAME} — Meme Maker & Template Editor` },
      {
        name: 'description',
        content:
          'Craft memes in seconds: pick a template, add your own funny text, customize fonts, outlines and stickers, then download your meme as PNG or JPG — free, right in your browser.',
      },
      { property: 'og:title', content: `${APP_NAME} — Meme Maker & Template Editor` },
      {
        property: 'og:description',
        content: 'Pick a template, add your own funny text, customize it and download your meme.',
      },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary_large_image' },
    ],
    links: [{ rel: 'canonical', href: '/' }, ...FONT_LINKS],
  }),
  component: HomeEditor,
})

function HomeEditor() {
  const { template: loaderTemplate } = Route.useLoaderData()
  const query = useQuery({
    queryKey: ['home-default-template'],
    queryFn: async () => {
      const sections = await getHomeSections()
      return sections.featured
    },
    initialData: loaderTemplate ?? undefined,
    staleTime: 5 * 60_000,
  })
  const template = query.data ?? loaderTemplate ?? null

  if (query.isPending && !template) {
    return (
      <div className="flex h-[100dvh] flex-col items-center justify-center gap-2 bg-[#F7F7F5] px-4 dark:bg-zinc-950" aria-busy="true" aria-label="Loading editor">
        <DelayedLoader delayMs={300} />
        <div className="h-2/3 w-full max-w-3xl animate-pulse rounded-2xl bg-zinc-200/70 dark:bg-zinc-800/70" />
      </div>
    )
  }

  return <MemeEditor template={template} homeMode />
}
