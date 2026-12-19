import { useEffect } from 'react'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { Heart, LayoutGrid } from 'lucide-react'
import { Button } from '#/components/ui/button'
import { Skeleton } from '#/components/ui/skeleton'
import { TemplateCard } from '#/components/templates/TemplateCard'
import { listFavorites } from '#/features/templates'
import { useCurrentUser } from '#/hooks/use-current-user'
import { APP_NAME } from '#/lib/config'

export const Route = createFileRoute('/favorites')({
  head: () => ({
    meta: [
      { title: `Favorite Templates | ${APP_NAME}` },
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: Favorites,
})

function Favorites() {
  const navigate = useNavigate()
  const { data: me, isPending: mePending } = useCurrentUser()

  useEffect(() => {
    if (!mePending && !me) void navigate({ to: '/login', search: { redirect: '/favorites' } })
  }, [mePending, me, navigate])

  const query = useQuery({
    queryKey: ['favorites'],
    queryFn: () => listFavorites(),
    enabled: Boolean(me),
    staleTime: 30_000,
  })

  if (mePending || !me) return <p className="py-10 text-center text-sm text-zinc-500" aria-busy="true">Loading favorites…</p>

  const items = query.data ?? []

  return (
    <div className="space-y-5">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-black tracking-tight text-zinc-900 dark:text-zinc-50">
          <Heart className="size-6 fill-red-500 text-red-500" aria-hidden /> Favorite Templates
        </h1>
        <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">Templates you saved for quick remixes.</p>
      </div>

      {query.isPending ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4" aria-label="Loading favorites">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="aspect-[4/3.4] rounded-2xl" />
          ))}
        </div>
      ) : query.isError ? (
        <p role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center text-sm font-medium text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
          Could not load your favorites.
        </p>
      ) : !items.length ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 bg-white/70 p-10 text-center dark:border-zinc-700 dark:bg-zinc-900/60">
          <Heart className="mx-auto size-10 text-zinc-400" aria-hidden />
          <h2 className="mt-3 text-lg font-bold text-zinc-900 dark:text-zinc-50">No favorites yet</h2>
          <p className="mx-auto mt-1 max-w-sm text-sm text-zinc-600 dark:text-zinc-300">
            Tap the heart on any template to save it here.
          </p>
          <Link to="/templates" className="mt-4 inline-block">
            <Button><LayoutGrid aria-hidden /> Browse templates</Button>
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {items.map((t) => (
            <TemplateCard key={t.id} template={t} />
          ))}
        </div>
      )}
    </div>
  )
}
