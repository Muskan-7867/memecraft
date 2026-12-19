import { createFileRoute } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, ImagePlus, Loader2, RefreshCw, ShieldAlert } from 'lucide-react'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import { Skeleton } from '#/components/ui/skeleton'
import { AdminShell } from '#/components/layout/AdminShell'
import { getTemplateAnalytics } from '#/features/admin'
import { syncImgflipTemplates } from '#/features/templates'
import { formatCount } from '#/lib/utils'

export const Route = createFileRoute('/admin/providers')({
  component: AdminSources,
})

function AdminSources() {
  const queryClient = useQueryClient()
  const analytics = useQuery({ queryKey: ['template-analytics'], queryFn: () => getTemplateAnalytics(), staleTime: 30_000 })

  const syncMutation = useMutation({
    mutationFn: () => syncImgflipTemplates(),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['template-analytics'] })
      void queryClient.invalidateQueries({ queryKey: ['home-sections'] })
      void queryClient.invalidateQueries({ queryKey: ['admin-templates'] })
      void queryClient.invalidateQueries({ queryKey: ['templates'] })
    },
  })

  const totals = analytics.data?.totals

  return (
    <AdminShell title="Template Sources" subtitle="Where templates come from, and keeping the library in sync.">
      <div className="space-y-4">
        <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900" aria-label="Imgflip source">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300">
                <ImagePlus className="size-5" aria-hidden />
              </span>
              <div>
                <h2 className="font-bold text-zinc-900 dark:text-zinc-50">Imgflip</h2>
                <p className="max-w-xl text-sm text-zinc-500 dark:text-zinc-400">
                  Public meme-template API (no key required). Syncing upserts templates by their Imgflip ID — existing
                  featured flags, categories and usage counters are preserved. Responses are cached server-side.
                </p>
                <p className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-zinc-400">
                  <CheckCircle2 className="size-3.5 text-emerald-500" aria-hidden />
                  {analytics.isPending ? 'Counting…' : `${formatCount(totals?.templates ?? 0)} templates in library · ${formatCount(totals?.activeTemplates ?? 0)} active`}
                </p>
              </div>
            </div>
            <Badge variant="success">Active</Badge>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button onClick={() => syncMutation.mutate()} disabled={syncMutation.isPending}>
              {syncMutation.isPending ? <Loader2 className="animate-spin" aria-hidden /> : <RefreshCw aria-hidden />}
              {syncMutation.isPending ? 'Syncing…' : 'Sync Imgflip templates'}
            </Button>
            {syncMutation.isSuccess && (
              <span role="status" className="text-sm font-medium text-emerald-600 dark:text-emerald-400">
                Synced {syncMutation.data.synced} templates ({syncMutation.data.created} new, {syncMutation.data.updated} updated).
              </span>
            )}
            {syncMutation.isError && (
              <span role="alert" className="text-sm font-medium text-red-600 dark:text-red-400">
                Sync failed — Imgflip may be unreachable. The existing library keeps working.
              </span>
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900" aria-label="Custom source">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-bold text-zinc-900 dark:text-zinc-50">First-party uploads</h2>
              <p className="mt-1 max-w-xl text-sm text-zinc-500 dark:text-zinc-400">
                Admins can add custom templates (Template Management) with images stored in object storage. Prefer
                first-party assets whenever licensing is unclear — external images carry their own usage terms.
              </p>
            </div>
            <Badge variant="secondary">Manual curation</Badge>
          </div>
        </section>

        <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5 dark:border-amber-500/30 dark:bg-amber-500/10" aria-label="Usage rights">
          <h2 className="flex items-center gap-2 font-bold text-zinc-900 dark:text-zinc-50">
            <ShieldAlert className="size-5 text-amber-500" aria-hidden /> Usage rights & attribution
          </h2>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-zinc-700 dark:text-zinc-200">
            <li>Template images remain the property of their respective creators/platforms; check Imgflip&apos;s current terms before commercial use.</li>
            <li>Template landing pages credit the source (Imgflip or custom) next to the preview.</li>
            <li>Archive (don&apos;t just feature) any template you don&apos;t have rights to redistribute.</li>
          </ul>
        </section>

        {analytics.isPending && <Skeleton className="h-24 rounded-2xl" aria-label="Loading source stats" />}
      </div>
    </AdminShell>
  )
}
