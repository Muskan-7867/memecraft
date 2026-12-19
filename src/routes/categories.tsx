import { Link, createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, Tags } from 'lucide-react'
import { Skeleton } from '#/components/ui/skeleton'
import { getCategories } from '#/features/users'
import { APP_NAME } from '#/lib/config'
import { formatCount } from '#/lib/utils'

export const Route = createFileRoute('/categories')({
  head: () => ({
    meta: [
      { title: `Template Categories | ${APP_NAME}` },
      { name: 'description', content: 'Browse meme template categories — classic memes, animals, movies, gaming, reactions and more.' },
    ],
    links: [{ rel: 'canonical', href: '/categories' }],
  }),
  component: CategoriesPage,
})

function CategoriesPage() {
  const query = useQuery({ queryKey: ['categories'], queryFn: () => getCategories(), staleTime: 5 * 60_000 })

  return (
    <div className="space-y-5">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-black tracking-tight text-zinc-900 dark:text-zinc-50">
          <Tags className="size-6 text-brand-600 dark:text-brand-400" aria-hidden /> Categories
        </h1>
        <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">Find templates by theme, then make them yours.</p>
      </div>

      {query.isPending ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Loading categories">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-2xl" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {(query.data ?? []).map((c) => (
            <Link
              key={c.id}
              to="/templates"
              search={{ category: c.slug }}
              className="group rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md dark:border-zinc-800 dark:bg-zinc-900"
            >
              <span
                className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl text-base font-black text-white"
                style={{ backgroundColor: c.color || '#7c3aed' }}
                aria-hidden
              >
                {c.name.charAt(0)}
              </span>
              <h2 className="font-bold text-zinc-900 group-hover:text-brand-700 dark:text-zinc-50 dark:group-hover:text-brand-300">{c.name}</h2>
              {c.description && <p className="mt-0.5 line-clamp-2 text-sm text-zinc-500 dark:text-zinc-400">{c.description}</p>}
              <p className="mt-2 flex items-center gap-1 text-xs font-semibold text-zinc-400">
                {formatCount(c.postCount)} templates <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden />
              </p>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
