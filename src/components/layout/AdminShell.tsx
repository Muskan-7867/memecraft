import { Link, useLocation } from '@tanstack/react-router'
import {
  Activity,
  BarChart3,
  FolderKanban,
  LayoutDashboard,
  PlugZap,
  Settings,
  ShieldAlert,
  Users,
  FileImage,
} from 'lucide-react'
import { Button } from '#/components/ui/button'
import { useCurrentUser } from '#/hooks/use-current-user'
import { cn } from '#/lib/utils'

const ADMIN_NAV = [
  { to: '/admin', label: 'Overview', icon: LayoutDashboard, exact: true },
  { to: '/admin/templates', label: 'Templates', icon: FileImage },
  { to: '/admin/categories', label: 'Categories', icon: FolderKanban },
  { to: '/admin/providers', label: 'Sources', icon: PlugZap },
  { to: '/admin/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/admin/users', label: 'Users', icon: Users },
  { to: '/admin/settings', label: 'Settings', icon: Settings },
] as const

export function AdminShell({
  title,
  subtitle,
  children,
}: {
  title: string
  subtitle?: string
  children: React.ReactNode
}) {
  const { data: me, isLoading } = useCurrentUser()
  const pathname = useLocation({ select: (l) => l.pathname })

  const authorized = me && (me.role === 'ADMIN' || me.role === 'MODERATOR')

  return (
    <>
      {!isLoading && !authorized ? (
        <div className="rounded-2xl border border-zinc-200 bg-white p-10 text-center dark:border-zinc-800 dark:bg-zinc-900">
          <ShieldAlert className="mx-auto h-10 w-10 text-red-500" />
          <h1 className="mt-3 text-xl font-black">Moderator / Admin Access Required</h1>
          <p className="mt-1 text-sm text-zinc-500">
            You do not have permission to view this area.
          </p>
          <Link to="/" className="mt-4 inline-block">
            <Button variant="outline">Back to Home</Button>
          </Link>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="flex items-center gap-2 text-2xl font-black tracking-tight">
                <Activity className="h-6 w-6 text-brand-500" />
                {title}
              </h1>
              {subtitle && <p className="text-sm text-zinc-500 dark:text-zinc-400">{subtitle}</p>}
            </div>
          </div>

          <nav className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
            {ADMIN_NAV.map((item) => {
              const Icon = item.icon
              const active = 'exact' in item && item.exact
                ? pathname === item.to
                : pathname.startsWith(item.to)
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={cn(
                    'flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold transition',
                    active
                      ? 'bg-brand-600 text-white'
                      : 'border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800',
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </Link>
              )
            })}
          </nav>

          {children}
        </div>
      )}
    </>
  )
}
