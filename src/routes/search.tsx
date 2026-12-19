import { createFileRoute, redirect } from '@tanstack/react-router'

/** Legacy entry point: template search lives on /templates now. */
export const Route = createFileRoute('/search')({
  validateSearch: (search: Record<string, unknown>) => ({
    q: typeof search.q === 'string' ? search.q : undefined,
  }),
  loaderDeps: ({ search }) => ({ q: search.q }),
  loader: ({ deps }) => {
    throw redirect({
      to: '/templates',
      search: { q: deps.q || undefined },
    })
  },
})
