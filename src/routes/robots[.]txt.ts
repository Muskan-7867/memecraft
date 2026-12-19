import { createFileRoute } from '@tanstack/react-router'
import { APP_URL } from '#/lib/config'

export const Route = createFileRoute('/robots.txt')({
  server: {
    handlers: {
      GET: () => {
        const body = [
          'User-agent: *',
          'Allow: /',
          'Disallow: /admin',
          'Disallow: /api/',
          'Disallow: /login',
          'Disallow: /register',
          'Disallow: /forgot-password',
          'Disallow: /reset-password',
          'Disallow: /settings',
          'Disallow: /profile',
          'Disallow: /favorites',
          'Disallow: /my-memes',
          'Disallow: /create',
          `Sitemap: ${APP_URL.replace(/\/$/, '')}/sitemap.xml`,
          '',
        ].join('\n')

        return new Response(body, {
          status: 200,
          headers: {
            'Content-Type': 'text/plain; charset=utf-8',
            'Cache-Control': 'public, max-age=3600',
          },
        })
      },
    },
  },
})
