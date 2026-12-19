import { useEffect } from 'react'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ImagePlus, PenSquare, Trash2 } from 'lucide-react'
import { Button } from '#/components/ui/button'
import { Skeleton } from '#/components/ui/skeleton'
import { deleteProject, listProjects } from '#/features/projects'
import { useCurrentUser } from '#/hooks/use-current-user'
import { APP_NAME } from '#/lib/config'
import { formatDate } from '#/lib/utils'

export const Route = createFileRoute('/my-memes')({
  head: () => ({
    meta: [
      { title: `My Memes | ${APP_NAME}` },
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: MyMemes,
})

function MyMemes() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { data: me, isPending: mePending } = useCurrentUser()

  useEffect(() => {
    if (!mePending && !me) void navigate({ to: '/login', search: { redirect: '/my-memes' } })
  }, [mePending, me, navigate])

  const query = useQuery({
    queryKey: ['projects'],
    queryFn: () => listProjects(),
    enabled: Boolean(me),
    staleTime: 30_000,
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteProject({ data: { id } }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['projects'] }),
  })

  if (mePending || !me) return <p className="py-10 text-center text-sm text-zinc-500" aria-busy="true">Loading your memes…</p>

  const items = query.data ?? []

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-black tracking-tight text-zinc-900 dark:text-zinc-50">
            <ImagePlus className="size-6 text-brand-600 dark:text-brand-400" aria-hidden /> My Memes
          </h1>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            Your saved editable projects. Open any of them to keep tweaking.
          </p>
        </div>
        <Link to="/create">
          <Button><PenSquare aria-hidden /> New meme</Button>
        </Link>
      </div>

      {query.isPending ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4" aria-label="Loading projects">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="aspect-[4/3.4] rounded-2xl" />
          ))}
        </div>
      ) : query.isError ? (
        <p role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center text-sm font-medium text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
          Could not load your saved memes.
        </p>
      ) : !items.length ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 bg-white/70 p-10 text-center dark:border-zinc-700 dark:bg-zinc-900/60">
          <ImagePlus className="mx-auto size-10 text-zinc-400" aria-hidden />
          <h2 className="mt-3 text-lg font-bold text-zinc-900 dark:text-zinc-50">No saved memes yet</h2>
          <p className="mx-auto mt-1 max-w-sm text-sm text-zinc-600 dark:text-zinc-300">
            Create a meme, hit <strong>Save project</strong>, and it will live here — editable forever.
          </p>
          <Link to="/templates" className="mt-4 inline-block">
            <Button>Pick a template</Button>
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {items.map((p) => (
            <article key={p.id} className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
              <Link
                to={p.templateSlug ? '/create/$slug' : '/create'}
                params={p.templateSlug ? { slug: p.templateSlug } : undefined}
                search={{ project: p.id }}
                className="block aspect-[4/3] overflow-hidden bg-zinc-100 dark:bg-zinc-800"
                aria-label={`Open project ${p.title}`}
              >
                <img src={p.imageUrl} alt={`${p.title} meme`} loading="lazy" className="h-full w-full object-cover" />
              </Link>
              <div className="flex items-center gap-2 p-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-zinc-900 dark:text-zinc-50">{p.title}</p>
                  <p className="text-xs text-zinc-400">Saved {formatDate(p.updatedAt ?? p.createdAt)}</p>
                </div>
                <Button
                  variant="ghost"
                  size="iconSm"
                  aria-label={`Delete ${p.title}`}
                  className="text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10"
                  disabled={deleteMutation.isPending}
                  onClick={() => {
                    if (window.confirm(`Delete "${p.title}"? This cannot be undone.`)) deleteMutation.mutate(p.id)
                  }}
                >
                  <Trash2 aria-hidden />
                </Button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  )
}
