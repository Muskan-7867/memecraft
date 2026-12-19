import { useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { useMutation } from '@tanstack/react-query'
import { Eye, Heart, MousePointerClick, PenSquare } from 'lucide-react'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import { toggleFavorite } from '#/features/templates'
import { useCurrentUser } from '#/hooks/use-current-user'
import { formatCount } from '#/lib/utils'
import { cn } from '#/lib/utils'
import type { TemplateOut } from '#/lib/server/templates.server'

export function FavoriteButton({ template, className }: { template: TemplateOut; className?: string }) {
  const navigate = useNavigate()
  const { data: me } = useCurrentUser()
  const [favorite, setFavorite] = useState(template.isFavorite)

  const mutation = useMutation({
    mutationFn: () => toggleFavorite({ data: { templateId: template.id } }),
    onSuccess: (res) => setFavorite(res.favorite),
    onError: () => setFavorite((f) => !f),
  })

  return (
    <button
      type="button"
      aria-label={favorite ? `Remove ${template.name} from favorites` : `Save ${template.name} to favorites`}
      aria-pressed={favorite}
      disabled={mutation.isPending}
      onClick={(e) => {
        e.preventDefault()
        e.stopPropagation()
        if (!me) {
          void navigate({ to: '/login', search: { redirect: `/templates/${template.slug}` } })
          return
        }
        setFavorite((f) => !f)
        mutation.mutate()
      }}
      className={cn(
        'flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-zinc-600 shadow-md backdrop-blur transition hover:scale-105 dark:bg-zinc-900/90 dark:text-zinc-300',
        favorite && 'text-red-500',
        className,
      )}
    >
      <Heart className={cn('size-4.5', favorite && 'fill-red-500')} aria-hidden />
    </button>
  )
}

export function TemplateCard({ template }: { template: TemplateOut }) {
  return (
    <article className="group relative flex flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg dark:border-zinc-800 dark:bg-zinc-900">
      <Link to="/templates/$slug" params={{ slug: template.slug }} className="relative block aspect-[4/3] overflow-hidden bg-zinc-100 dark:bg-zinc-800" aria-label={`View ${template.name} template`}>
        <img
          src={template.imageUrl}
          alt={`${template.name} meme template`}
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
        />
        {template.isFeatured && (
          <Badge className="absolute left-2 top-2 bg-brand-600 text-white shadow">Featured</Badge>
        )}
      </Link>
      <FavoriteButton template={template} className="absolute right-2 top-2" />
      <div className="flex flex-1 flex-col p-3">
        <div className="flex items-start justify-between gap-2">
          <Link to="/templates/$slug" params={{ slug: template.slug }} className="min-w-0">
            <h3 className="line-clamp-1 font-bold text-zinc-900 hover:text-brand-700 dark:text-zinc-50 dark:hover:text-brand-300">{template.name}</h3>
          </Link>
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
          {template.category && (
            <Link to="/templates" search={{ category: template.category.slug }}>
              <Badge variant="outline" className="hover:border-brand-400 hover:text-brand-600 dark:hover:text-brand-300">{template.category.name}</Badge>
            </Link>
          )}
          <span className="ml-auto inline-flex items-center gap-1" title="Times used in the editor">
            <MousePointerClick className="size-3.5" aria-hidden /> {formatCount(template.usageCount)}
          </span>
          <span className="inline-flex items-center gap-1" title="Template page views">
            <Eye className="size-3.5" aria-hidden /> {formatCount(template.viewCount)}
          </span>
        </div>
        <Link to="/create/$slug" params={{ slug: template.slug }} className="mt-3 block">
          <Button className="w-full" size="sm">
            <PenSquare aria-hidden /> Use Template
          </Button>
        </Link>
      </div>
    </article>
  )
}

export function TemplateCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900" aria-busy="true">
      <div className="aspect-[4/3] animate-pulse bg-zinc-200/80 dark:bg-zinc-800/80" />
      <div className="space-y-2 p-3">
        <div className="h-4 w-2/3 animate-pulse rounded bg-zinc-200/80 dark:bg-zinc-800/80" />
        <div className="h-9 w-full animate-pulse rounded-lg bg-zinc-200/80 dark:bg-zinc-800/80" />
      </div>
    </div>
  )
}
