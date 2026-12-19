import { Link, createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { BarChart3, Eye, FileImage, Heart, ImagePlus, MousePointerClick } from 'lucide-react'
import { Badge } from '#/components/ui/badge'
import { Skeleton } from '#/components/ui/skeleton'
import { AdminShell } from '#/components/layout/AdminShell'
import { getTemplateAnalytics } from '#/features/admin'
import { formatCount } from '#/lib/utils'

export const Route = createFileRoute('/admin/analytics')({
  component: AdminAnalytics,
})

function BarSeries({ title, data, color }: { title: string; data: { date: string; count: number }[]; color: string }) {
  const max = Math.max(1, ...data.map((d) => d.count))
  return (
    <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900" aria-label={title}>
      <h2 className="mb-3 text-sm font-bold text-zinc-900 dark:text-zinc-50">{title} <span className="font-normal text-zinc-400">(last 14 days)</span></h2>
      <div className="flex h-32 items-end gap-1" role="img" aria-label={`${title} bar chart`}>
        {data.map((d) => (
          <div key={d.date} className="group relative flex-1" title={`${d.date}: ${d.count}`}>
            <div
              className="w-full rounded-t-md transition-all group-hover:opacity-80"
              style={{ height: `${Math.max(3, (d.count / max) * 100)}%`, backgroundColor: color, minHeight: 3 }}
            />
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-[10px] text-zinc-400">
        <span>{data[0]?.date}</span>
        <span>{data[data.length - 1]?.date}</span>
      </div>
    </section>
  )
}

function AdminAnalytics() {
  const query = useQuery({ queryKey: ['template-analytics'], queryFn: () => getTemplateAnalytics(), staleTime: 60_000 })

  if (query.isPending) {
    return (
      <AdminShell title="Usage Analytics" subtitle="Template views, editor usage and generated memes.">
        <div className="grid gap-4 lg:grid-cols-2" aria-label="Loading analytics">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-44 rounded-2xl" />
          ))}
        </div>
      </AdminShell>
    )
  }

  if (query.isError || !query.data) {
    return (
      <AdminShell title="Usage Analytics" subtitle="Template views, editor usage and generated memes.">
        <p role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center text-sm font-medium text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
          Could not load analytics.
        </p>
      </AdminShell>
    )
  }

  const a = query.data
  const catMax = Math.max(1, ...a.categoryCounts.map((c) => c.count))

  return (
    <AdminShell title="Usage Analytics" subtitle="Template views, editor usage and generated memes — real counts only.">
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          {[
            { icon: FileImage, label: 'Templates', value: a.totals.templates },
            { icon: Eye, label: 'Template views', value: a.totals.views },
            { icon: MousePointerClick, label: 'Editor opens', value: a.totals.totalUsage },
            { icon: ImagePlus, label: 'Generated memes', value: a.totals.generated },
            { icon: Heart, label: 'Favorites', value: a.totals.favorites },
            { icon: BarChart3, label: 'Active templates', value: a.totals.activeTemplates },
          ].map((s) => {
            const Icon = s.icon
            return (
              <div key={s.label} className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
                <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-zinc-400">
                  <Icon className="size-3.5" aria-hidden /> {s.label}
                </p>
                <p className="mt-1 text-2xl font-black tabular-nums text-zinc-900 dark:text-zinc-50">{formatCount(s.value)}</p>
              </div>
            )
          })}
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <BarSeries title="Template views" data={a.viewsByDay} color="#7c3aed" />
          <BarSeries title="Memes generated (saved projects)" data={a.generatedByDay} color="#06b6d4" />
          <BarSeries title="Templates added" data={a.templatesByDay} color="#f59e0b" />

          <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900" aria-label="Top templates">
            <h2 className="mb-3 text-sm font-bold text-zinc-900 dark:text-zinc-50">Most used templates</h2>
            {a.topByUsage.length ? (
              <ul className="space-y-2">
                {a.topByUsage.map((t) => (
                  <li key={t.id} className="flex items-center gap-3">
                    <img src={t.imageUrl} alt="" loading="lazy" className="h-10 w-10 shrink-0 rounded-lg object-cover" />
                    <Link to="/templates/$slug" params={{ slug: t.slug }} className="min-w-0 flex-1 truncate text-sm font-semibold text-zinc-800 hover:text-brand-600 dark:text-zinc-100 dark:hover:text-brand-300">
                      {t.name}
                    </Link>
                    <Badge variant="secondary">{formatCount(t.usageCount)} uses</Badge>
                    <span className="text-xs tabular-nums text-zinc-400">{formatCount(t.viewCount)} views</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-zinc-400">No usage yet.</p>
            )}

            <h2 className="mb-2 mt-5 text-sm font-bold text-zinc-900 dark:text-zinc-50">Templates per category</h2>
            <div className="space-y-1.5">
              {a.categoryCounts.map((c) => (
                <div key={c.slug} className="flex items-center gap-2 text-sm">
                  <span className="w-36 truncate font-medium text-zinc-700 dark:text-zinc-200">{c.name}</span>
                  <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800" aria-hidden>
                    <div className="h-full rounded-full bg-brand-500" style={{ width: `${Math.max(2, (c.count / catMax) * 100)}%` }} />
                  </div>
                  <span className="w-10 text-right font-semibold tabular-nums text-zinc-600 dark:text-zinc-300">{formatCount(c.count)}</span>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </AdminShell>
  )
}
