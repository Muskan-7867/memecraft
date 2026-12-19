import { Link, createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { Eye, FileImage, Heart, ImagePlus, MousePointerClick, LayoutGrid } from 'lucide-react'
import { Badge } from '#/components/ui/badge'
import { Skeleton } from '#/components/ui/skeleton'
import { AdminShell } from '#/components/layout/AdminShell'
import { getTemplateAnalytics } from '#/features/admin'
import { formatCount } from '#/lib/utils'

export const Route = createFileRoute('/admin/')({
  component: AdminOverview,
})

function StatCard({ icon: Icon, label, value, accent }: { icon: typeof FileImage; label: string; value: number; accent?: string }) {
  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex items-center justify-between">
        <p className="text-xs font-bold uppercase tracking-wide text-zinc-400">{label}</p>
        <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${accent ?? 'bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300'}`}>
          <Icon className="size-4" aria-hidden />
        </span>
      </div>
      <p className="mt-1.5 text-2xl font-black tabular-nums text-zinc-900 dark:text-zinc-50">{formatCount(value)}</p>
    </div>
  )
}

function AdminOverview() {
  const query = useQuery({ queryKey: ['template-analytics'], queryFn: () => getTemplateAnalytics(), staleTime: 30_000 })

  return (
    <AdminShell title="Template Dashboard" subtitle="Library health, usage and recent activity.">
      {query.isPending ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3" aria-label="Loading stats">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-2xl" />
          ))}
        </div>
      ) : query.isError || !query.data ? (
        <p role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center text-sm font-medium text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
          Could not load dashboard stats.
        </p>
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
            <StatCard icon={LayoutGrid} label="Total templates" value={query.data.totals.templates} />
            <StatCard icon={FileImage} label="Active templates" value={query.data.totals.activeTemplates} accent="bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300" />
            <StatCard icon={ImagePlus} label="Generated memes" value={query.data.totals.generated} accent="bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300" />
            <StatCard icon={Eye} label="Template views" value={query.data.totals.views} accent="bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300" />
            <StatCard icon={MousePointerClick} label="Editor opens" value={query.data.totals.totalUsage} accent="bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300" />
            <StatCard icon={Heart} label="Favorites" value={query.data.totals.favorites} accent="bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-300" />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900" aria-label="Most used templates">
              <h2 className="mb-3 font-bold text-zinc-900 dark:text-zinc-50">Most used templates</h2>
              {query.data.topByUsage.length ? (
                <ul className="space-y-2">
                  {query.data.topByUsage.map((t) => (
                    <li key={t.id}>
                      <Link to="/templates/$slug" params={{ slug: t.slug }} className="flex items-center gap-3 rounded-xl px-2 py-1.5 transition hover:bg-zinc-50 dark:hover:bg-zinc-800/60">
                        <img src={t.imageUrl} alt="" loading="lazy" className="h-11 w-11 shrink-0 rounded-lg object-cover" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-bold text-zinc-900 dark:text-zinc-50">{t.name}</span>
                          <span className="block text-xs text-zinc-400">{formatCount(t.usageCount)} uses · {formatCount(t.viewCount)} views</span>
                        </span>
                        {t.isFeatured && <Badge variant="default">Featured</Badge>}
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-zinc-500 dark:text-zinc-400">No templates yet — sync Imgflip from Template Sources.</p>
              )}
            </section>

            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900" aria-label="Templates per category">
              <h2 className="mb-3 font-bold text-zinc-900 dark:text-zinc-50">Templates per category</h2>
              <div className="space-y-1.5">
                {query.data.categoryCounts.map((c) => (
                  <div key={c.slug} className="flex items-center gap-2 text-sm">
                    <span className="w-36 truncate font-medium text-zinc-700 dark:text-zinc-200">{c.name}</span>
                    <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800" aria-hidden>
                      <div
                        className="h-full rounded-full bg-brand-500"
                        style={{ width: `${Math.max(2, (c.count / Math.max(1, ...query.data!.categoryCounts.map((x) => x.count))) * 100)}%` }}
                      />
                    </div>
                    <span className="w-10 text-right font-semibold tabular-nums text-zinc-600 dark:text-zinc-300">{formatCount(c.count)}</span>
                  </div>
                ))}
              </div>
              <Link to="/admin/templates" className="mt-4 inline-block text-sm font-semibold text-brand-600 hover:underline dark:text-brand-300">
                Manage templates →
              </Link>
            </section>
          </div>
        </div>
      )}
    </AdminShell>
  )
}
