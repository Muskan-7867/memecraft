import { createFileRoute, redirect } from '@tanstack/react-router'

/** Legacy entry point: template search lives on the homepage editor. */
export const Route = createFileRoute('/search')({
  loader: () => {
    throw redirect({ to: '/' })
  },
})
