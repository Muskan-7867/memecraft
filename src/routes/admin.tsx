import { Outlet, createFileRoute, redirect } from '@tanstack/react-router'
import { getMe } from '#/features/users'

/**
 * Admin segment guard. Every server function used by admin pages re-checks
 * the role server-side; this beforeLoad just keeps non-staff out of the UI.
 * Page chrome (title + tab nav) comes from AdminShell in each page.
 */
export const Route = createFileRoute('/admin')({
  beforeLoad: async () => {
    const me = await getMe()
    if (!me) throw redirect({ to: '/login', search: { redirect: '/admin' } })
    if (me.role !== 'ADMIN' && me.role !== 'MODERATOR') throw redirect({ to: '/' })
    return { me }
  },
  head: () => ({
    meta: [
      { title: 'Admin | MemeCraft' },
      { name: 'robots', content: 'noindex, nofollow' },
    ],
  }),
  component: () => <Outlet />,
})
