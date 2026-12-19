import { HeadContent, Outlet, Scripts, createRootRouteWithContext } from '@tanstack/react-router'
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query'

import appCss from '../styles.css?url'
import { queryClient } from '#/lib/query-client'
import { APP_NAME, APP_TAGLINE, APP_URL } from '#/lib/config'
import { AppLayout } from '#/components/layout/AppLayout'

export interface RouterContext {
  queryClient: QueryClient
}

export const Route = createRootRouteWithContext<RouterContext>()({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: `${APP_NAME} — ${APP_TAGLINE}` },
      {
        name: 'description',
        content: `${APP_NAME}: discover trending memes, create custom memes, share GIFs, and connect with creators.`,
      },
      { property: 'og:type', content: 'website' },
      { property: 'og:site_name', content: APP_NAME },
      { property: 'og:image', content: `${APP_URL.replace(/\/$/, '')}/logo.png` },
    ],
    links: [
      { rel: 'stylesheet', href: appCss },
      { rel: 'icon', type: 'image/png', href: '/favicon.png' },
      { rel: 'apple-touch-icon', href: '/favicon.png' },
      { rel: 'preload', as: 'image', href: '/logo.png' },
    ],
  }),
  component: RootComponent,
  shellComponent: RootDocument,
  notFoundComponent: NotFoundPage,
  errorComponent: ErrorPage,
})

function NotFoundPage() {
  return (
    <div className="rounded-3xl border border-dashed border-zinc-300 bg-white/70 p-12 text-center dark:border-zinc-700 dark:bg-zinc-900/60">
      <p className="text-6xl font-black text-brand-600 dark:text-brand-400">404</p>
      <h1 className="mt-3 text-xl font-bold text-zinc-900 dark:text-zinc-50">This meme escaped the universe</h1>
      <p className="mx-auto mt-1 max-w-sm text-sm text-zinc-600 dark:text-zinc-300">
        The page you are looking for does not exist or was removed by a moderator.
      </p>
      <a
        href="/"
        className="mt-5 inline-flex h-10 items-center rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700"
      >
        Back to the feed
      </a>
    </div>
  )
}

function ErrorPage({ error }: { error: unknown }) {
  return (
    <div className="rounded-3xl border border-red-200 bg-red-50 p-12 text-center dark:border-red-500/30 dark:bg-red-500/10" role="alert">
      <h1 className="text-xl font-bold text-zinc-900 dark:text-zinc-50">Something broke</h1>
      <p className="mx-auto mt-1 max-w-md text-sm text-zinc-600 dark:text-zinc-300">
        {error instanceof Error ? error.message : 'An unexpected error occurred.'}
      </p>
      <a
        href="/"
        className="mt-5 inline-flex h-10 items-center rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700"
      >
        Back to the feed
      </a>
    </div>
  )
}

function RootComponent() {
  return (
    <QueryClientProvider client={queryClient}>
      <AppLayout>
        <Outlet />
      </AppLayout>
    </QueryClientProvider>
  )
}

const THEME_INIT_SCRIPT = `
(function(){
  try {
    var t = localStorage.getItem('memecraft-theme');
    var dark = t === 'dark';
    document.documentElement.classList.toggle('dark', dark);
  } catch (e) {}
})();
`

function RootDocument({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="bg-zinc-50 text-zinc-900 antialiased dark:bg-zinc-950 dark:text-zinc-100">
        {children}
        <Scripts />
      </body>
    </html>
  )
}
