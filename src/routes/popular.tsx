import { createFileRoute } from '@tanstack/react-router'
import { Flame } from 'lucide-react'
import { TemplateGallery } from '#/components/templates/TemplateGallery'
import { APP_NAME } from '#/lib/config'

export const Route = createFileRoute('/popular')({
  head: () => ({
    meta: [
      { title: `Popular Meme Templates | ${APP_NAME}` },
      { name: 'description', content: 'The most-used meme templates on MemeCraft, ranked by real editor usage.' },
      { property: 'og:title', content: `Popular Meme Templates | ${APP_NAME}` },
    ],
    links: [{ rel: 'canonical', href: '/popular' }],
  }),
  component: PopularPage,
})

function PopularPage() {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-black tracking-tight text-zinc-900 dark:text-zinc-50">
          <Flame className="size-6 text-pop-500" aria-hidden /> Popular Templates
        </h1>
        <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
          Ranked by how often creators have opened them in the editor.
        </p>
      </div>
      <TemplateGallery fixedSort="popular" showControls={false} />
    </div>
  )
}
