import { useEffect, useRef, useState } from 'react'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { AlertTriangle, ImagePlus, LayoutGrid, Loader2, RefreshCw, Search } from 'lucide-react'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { TemplateCard, TemplateCardSkeleton } from '#/components/templates/TemplateCard'
import { listTemplates } from '#/features/templates'
import { getCategories } from '#/features/users'
import { cn } from '#/lib/utils'

type Sort = 'popular' | 'newest' | 'trending'

interface TemplateGalleryProps {
  initialQ?: string
  initialCategory?: string
  initialSort?: Sort
  fixedSort?: Sort
  showControls?: boolean
  heading?: string
}

export function TemplateGallery({
  initialQ = '',
  initialCategory,
  initialSort = 'popular',
  fixedSort,
  showControls = true,
}: TemplateGalleryProps) {
  const [qInput, setQInput] = useState(initialQ)
  const [q, setQ] = useState(initialQ)
  const [category, setCategory] = useState<string | undefined>(initialCategory)
  const [sort, setSort] = useState<Sort>(fixedSort ?? initialSort)
  const sentinelRef = useRef<HTMLDivElement>(null)

  const categoriesQuery = useQuery({
    queryKey: ['categories'],
    queryFn: () => getCategories(),
    staleTime: 5 * 60_000,
  })

  const query = useInfiniteQuery({
    queryKey: ['templates', q, category ?? 'all', sort],
    queryFn: ({ pageParam }) =>
      listTemplates({ data: { q: q || undefined, categorySlug: category, sort, limit: 24, offset: pageParam } }),
    initialPageParam: 0,
    getNextPageParam: (lastPage, pages) => {
      const loaded = pages.reduce((n, p) => n + p.items.length, 0)
      return lastPage.hasMore ? loaded : undefined
    },
  })

  const { fetchNextPage, hasNextPage, isFetchingNextPage } = query

  useEffect(() => {
    const node = sentinelRef.current
    if (!node) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && hasNextPage && !isFetchingNextPage) void fetchNextPage()
      },
      { rootMargin: '500px' },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [fetchNextPage, hasNextPage, isFetchingNextPage])

  const items = query.data?.pages.flatMap((p) => p.items) ?? []

  const chip = (active: boolean) =>
    cn(
      'shrink-0 rounded-full px-3.5 py-1.5 text-sm font-bold transition',
      active
        ? 'bg-brand-600 text-white shadow-sm'
        : 'bg-white text-zinc-600 ring-1 ring-zinc-200 hover:bg-zinc-100 dark:bg-zinc-900 dark:text-zinc-300 dark:ring-zinc-800 dark:hover:bg-zinc-800',
    )

  return (
    <div className="space-y-4">
      {showControls && (
        <div className="space-y-3">
          <form
            role="search"
            className="relative max-w-xl"
            onSubmit={(e) => {
              e.preventDefault()
              setQ(qInput.trim())
            }}
          >
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" aria-hidden />
            <Input
              value={qInput}
              onChange={(e) => {
                setQInput(e.target.value)
                setQ(e.target.value.trim())
              }}
              placeholder="Search templates by name…"
              aria-label="Search templates"
              className="h-11 pl-9"
            />
          </form>

          <div className="scroll-thin -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1" role="group" aria-label="Filter by category">
            <button type="button" className={chip(!category)} onClick={() => setCategory(undefined)} aria-pressed={!category}>
              All
            </button>
            {(categoriesQuery.data ?? []).map((c) => (
              <button key={c.id} type="button" className={chip(category === c.slug)} onClick={() => setCategory(c.slug)} aria-pressed={category === c.slug}>
                {c.name}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Sort templates">
            <span className="text-sm font-semibold text-zinc-400">Sort:</span>
            {(['popular', 'trending', 'newest'] as Sort[]).map((s) => (
              <button key={s} type="button" className={chip(sort === s)} onClick={() => setSort(s)} aria-pressed={sort === s}>
                {s === 'popular' ? 'Most used' : s === 'trending' ? 'Trending' : 'Newest'}
              </button>
            ))}
          </div>
        </div>
      )}

      {query.isPending ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4" aria-label="Loading templates">
          {Array.from({ length: 8 }).map((_, i) => (
            <TemplateCardSkeleton key={i} />
          ))}
        </div>
      ) : query.isError ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-8 text-center dark:border-red-500/30 dark:bg-red-500/10" role="alert">
          <AlertTriangle className="mx-auto size-8 text-red-500" aria-hidden />
          <h2 className="mt-3 text-lg font-bold text-zinc-900 dark:text-zinc-50">Could not load templates</h2>
          <p className="mx-auto mt-1 max-w-sm text-sm text-zinc-600 dark:text-zinc-300">
            The template library could not be reached. Please try again in a moment.
          </p>
          <Button className="mt-4" onClick={() => void query.refetch()}>
            <RefreshCw aria-hidden /> Try again
          </Button>
        </div>
      ) : !items.length ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 bg-white/70 p-10 text-center dark:border-zinc-700 dark:bg-zinc-900/60">
          <LayoutGrid className="mx-auto size-10 text-zinc-400" aria-hidden />
          <h2 className="mt-3 text-lg font-bold text-zinc-900 dark:text-zinc-50">No templates found</h2>
          <p className="mx-auto mt-1 max-w-sm text-sm text-zinc-600 dark:text-zinc-300">
            {q ? `Nothing matches “${q}” yet. Try a different search.` : 'No templates in this category yet.'}
          </p>
          {(q || category) && (
            <Button
              variant="secondary"
              className="mt-4"
              onClick={() => {
                setQ('')
                setQInput('')
                setCategory(undefined)
              }}
            >
              Clear filters
            </Button>
          )}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {items.map((t) => (
              <TemplateCard key={t.id} template={t} />
            ))}
          </div>
          <div ref={sentinelRef} aria-hidden="true" />
          {isFetchingNextPage && (
            <p className="flex items-center justify-center gap-2 py-4 text-sm font-medium text-zinc-500 dark:text-zinc-400">
              <Loader2 className="size-4 animate-spin" aria-hidden /> Loading more templates…
            </p>
          )}
          {!hasNextPage && items.length > 8 && (
            <p className="flex items-center justify-center gap-1.5 py-3 text-center text-xs font-semibold uppercase tracking-wider text-zinc-400">
              <ImagePlus className="size-3.5" aria-hidden /> That&apos;s the whole library — go make something
            </p>
          )}
        </>
      )}
    </div>
  )
}
