import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { LayoutGrid } from 'lucide-react'
import { TemplateGallery } from '#/components/templates/TemplateGallery'
import { APP_NAME } from '#/lib/config'

export const Route = createFileRoute('/templates/')({
  validateSearch: z.object({
    q: z.string().optional(),
    category: z.string().optional(),
    sort: z.enum(['popular', 'newest', 'trending']).optional(),
  }),
  head: () => ({
    meta: [
      { title: `Meme Templates — Browse & Create | ${APP_NAME}` },
      {
        name: 'description',
        content: 'Browse hundreds of meme templates. Search by name, filter by category, then add your own text and download your meme.',
      },
      { property: 'og:title', content: `Meme Templates | ${APP_NAME}` },
      { property: 'og:description', content: 'Browse meme templates, add your text, and download your meme in seconds.' },
    ],
    links: [{ rel: 'canonical', href: '/templates' }],
  }),
  component: TemplatesPage,
})

function TemplatesPage() {
  const search = Route.useSearch()
  return (
    <div className="space-y-5">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-black tracking-tight text-zinc-900 dark:text-zinc-50">
          <LayoutGrid className="size-6 text-brand-600 dark:text-brand-400" aria-hidden /> Meme Templates
        </h1>
        <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
          Pick a template to open it in the editor — add text, customize, download.
        </p>
      </div>
      <TemplateGallery initialQ={search.q ?? ''} initialCategory={search.category} initialSort={search.sort ?? 'popular'} />
    </div>
  )
}
