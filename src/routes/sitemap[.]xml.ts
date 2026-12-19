import { createFileRoute } from '@tanstack/react-router'
import { APP_URL } from '#/lib/config'

const STATIC_PATHS = ['/', '/templates', '/popular', '/categories']

/**
 * Dynamic sitemap: homepage, gallery pages and approved (active) template
 * landing pages only. Private projects and admin/auth pages are excluded.
 */
export const Route = createFileRoute('/sitemap.xml')({
  server: {
    handlers: {
      GET: async () => {
        const base = APP_URL.replace(/\/$/, '')
        const urls = STATIC_PATHS.map(
          (p) => `<url><loc>${base}${p}</loc><changefreq>${p === '/' ? 'daily' : 'weekly'}</changefreq></url>`,
        )

        try {
          const { db } = await import('#/db/index')
          const { templates } = await import('#/db/schema/templates')
          const { eq, desc } = await import('drizzle-orm')

          const rows = await db
            .select({ slug: templates.slug, updatedAt: templates.updatedAt })
            .from(templates)
            .where(eq(templates.isActive, true))
            .orderBy(desc(templates.updatedAt))
            .limit(10000)

          for (const t of rows) {
            urls.push(
              `<url><loc>${base}/templates/${encodeURIComponent(t.slug)}</loc><lastmod>${new Date(t.updatedAt).toISOString()}</lastmod><changefreq>weekly</changefreq></url>`,
            )
          }
        } catch {
          /* static sitemap still returned */
        }

        const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>`
        return new Response(xml, {
          status: 200,
          headers: {
            'Content-Type': 'application/xml; charset=utf-8',
            'Cache-Control': 'public, max-age=1800',
          },
        })
      },
    },
  },
})
