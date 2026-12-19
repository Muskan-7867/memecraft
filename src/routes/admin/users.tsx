import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AdminShell } from '#/components/layout/AdminShell'
import { Avatar } from '#/components/ui/avatar'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { Skeleton } from '#/components/ui/skeleton'
import { actOnUser, listAdminUsers } from '#/features/admin'
import { APP_NAME } from '#/lib/config'

export const Route = createFileRoute('/admin/users')({
  head: () => ({ meta: [{ title: `User Management — ${APP_NAME}` }] }),
  component: AdminUsersPage,
})

function AdminUsersPage() {
  const queryClient = useQueryClient()
  const [q, setQ] = useState('')

  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'users', q],
    queryFn: () => listAdminUsers({ data: { q: q || undefined } }),
  })

  const act = useMutation({
    mutationFn: (vars: {
      userId: string
      action: 'SUSPEND' | 'UNSUSPEND' | 'MAKE_MODERATOR' | 'MAKE_USER'
    }) => actOnUser({ data: vars }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['admin', 'users'] }),
  })

  return (
    <AdminShell title="User Management" subtitle="Search users, adjust roles, or suspend accounts.">
      <Input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search by name, username, or email..."
        className="max-w-sm"
      />

      {isLoading ? (
        <Skeleton className="h-64 w-full rounded-2xl" />
      ) : (
        <div className="divide-y divide-zinc-100 overflow-hidden rounded-2xl border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900">
          {(data?.items ?? []).map((u: any) => (
            <div key={u.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="flex items-center gap-3">
                <Avatar src={u.image} name={u.name} size="sm" />
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold">{u.name}</span>
                    <Badge variant="secondary">{u.role}</Badge>
                    {u.banned && <Badge variant="danger">Suspended</Badge>}
                  </div>
                  <p className="text-xs text-zinc-500">
                    @{u.username} · {u.email}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={u.role}
                  onChange={(e) => {
                    const role = e.target.value
                    if (role === 'MODERATOR') act.mutate({ userId: u.id, action: 'MAKE_MODERATOR' })
                    else if (role === 'USER') act.mutate({ userId: u.id, action: 'MAKE_USER' })
                  }}
                  className="h-8 rounded-lg border border-zinc-200 bg-white px-2 text-xs dark:border-zinc-800 dark:bg-zinc-950"
                  aria-label={`Change role for ${u.name}`}
                >
                  <option value="USER">USER</option>
                  <option value="MODERATOR">MODERATOR</option>
                  <option value="ADMIN" disabled>ADMIN</option>
                </select>
                {u.banned ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => act.mutate({ userId: u.id, action: 'UNSUSPEND' })}
                  >
                    Restore
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => act.mutate({ userId: u.id, action: 'SUSPEND' })}
                  >
                    Suspend
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </AdminShell>
  )
}
