import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { AdminShell } from '#/components/layout/AdminShell'
import { Badge } from '#/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '#/components/ui/card'
import { Skeleton } from '#/components/ui/skeleton'
import { getPlatformSettings } from '#/features/admin'
import { APP_NAME } from '#/lib/config'

export const Route = createFileRoute('/admin/settings')({
  head: () => ({ meta: [{ title: `Platform Settings — ${APP_NAME}` }] }),
  component: AdminSettingsPage,
})

function AdminSettingsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'settings'],
    queryFn: () => getPlatformSettings(),
  })

  return (
    <AdminShell title="Platform Settings" subtitle="Environment, storage, moderation, and ranking configuration.">
      {isLoading ? (
        <Skeleton className="h-48 w-full rounded-2xl" />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Runtime Configuration</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {Object.entries(data ?? {}).map(([k, v]) => (
              <div
                key={k}
                className="flex items-center justify-between border-b border-zinc-100 pb-2 last:border-0 dark:border-zinc-800"
              >
                <span className="font-medium text-zinc-600 dark:text-zinc-300">{k}</span>
                {typeof v === 'boolean' ? (
                  <Badge variant={v ? 'success' : 'secondary'}>{v ? 'Enabled' : 'Disabled'}</Badge>
                ) : (
                  <span className="font-mono text-xs text-zinc-500">{String(v)}</span>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </AdminShell>
  )
}
