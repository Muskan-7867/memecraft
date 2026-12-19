import { useEffect } from 'react'
import { Link, createFileRoute, notFound } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { ChevronRight, Eye, Home, MousePointerClick, PenSquare } from 'lucide-react'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import { TemplateCard, FavoriteButton } from '#/components/templates/TemplateCard'
import { getRelatedTemplates, getTemplateBySlug, recordTemplateView } from '#/features/templates'
import { APP_NAME, APP_URL } from '#/lib/config'
import { formatCount } from '#/lib/utils'

export const Route = createFileRoute('/templates/$slug')({
  loader: async ({ params }) => {
    const template = await getTemplateBySlug({ data: { slug: params.slug } })
    if (!template) throw notFound()
    return { template }
  },
  head: ({ loaderData, params }) => {
    const t = loaderData?.template
    const title = t ? `${t.name} Meme Template — Make Yours | ${APP_NAME}` : 'Meme Template | ' + APP_NAME
    const description = t
      ? `Use the ${t.name} meme template. Add your own text in the free editor and download your meme in seconds.${t.category ? ` Category: ${t.category.name}.` : ''}`
      : 'Meme template on MemeCraft.'
    const canonical = `${APP_URL.replace(/\/$/, '')}/templates/${params.slug}`
    return {
      meta: [
        { title },
        { name: 'description', content: description },
        { property: 'og:title', content: title },
        { property: 'og:description', content: description },
        { property: 'og:type', content: 'website' },
        { property: 'og:url', content: canonical },
        ...(t ? [{ property: 'og:image', content: t.imageUrl }] : []),
        { name: 'twitter:card', content: 'summary_large_image' },
        { name: 'twitter:title', content: title },
        { name: 'twitter:description', content: description },
        ...(t ? [{ name: 'twitter:image', content: t.imageUrl }] : []),
      ],
      links: [{ rel: 'canonical', href: canonical }],
      scripts: t
        ? [
            {
              type: 'application/ld+json',
              children: JSON.stringify({
                '@context': 'https://schema.org',
                '@type': 'ImageObject',
                name: `${t.name} meme template`,
                description,
                contentUrl: t.imageUrl,
                width: t.width ?? undefined,
                height: t.height ?? undefined,
              }),
            },
          ]
        : [],
    }
  },
  component: TemplateLanding,
})

function TemplateLanding() {
  const loaderTemplate = Route.useLoaderData().template

  const query = useQuery({
    queryKey: ['template', loaderTemplate.slug],
    queryFn: () => getTemplateBySlug({ data: { slug: loaderTemplate.slug } }),
    initialData: loaderTemplate,
    staleTime: 60_000,
  })
  const template = query.data ?? loaderTemplate

  useEffect(() => {
    void recordTemplateView({ data: { slug: template.slug } }).catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [template.slug])

  const related = useQuery({
    queryKey: ['related-templates', template.id],
    queryFn: () => getRelatedTemplates({ data: { templateId: template.id, limit: 8 } }),
    staleTime: 60_000,
  })

  return (
    <div className="space-y-8">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1 text-sm text-zinc-500 dark:text-zinc-400">
        <Link to="/" className="flex items-center gap-1 font-medium hover:text-brand-600 dark:hover:text-brand-300">
          <Home className="size-3.5" aria-hidden /> Home
        </Link>
        <ChevronRight className="size-3.5" aria-hidden />
        <Link to="/templates" className="font-medium hover:text-brand-600 dark:hover:text-brand-300">Templates</Link>
        {template.category && (
          <>
            <ChevronRight className="size-3.5" aria-hidden />
            <Link to="/templates" search={{ category: template.category.slug }} className="font-medium hover:text-brand-600 dark:hover:text-brand-300">
              {template.category.name}
            </Link>
          </>
        )}
        <ChevronRight className="size-3.5" aria-hidden />
        <span aria-current="page" className="max-w-56 truncate font-semibold text-zinc-800 dark:text-zinc-100">{template.name}</span>
      </nav>

      <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="relative overflow-hidden rounded-3xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <img
            src={template.imageUrl}
            alt={`${template.name} meme template`}
            className="max-h-[560px] w-full object-contain bg-zinc-50 dark:bg-zinc-900"
          />
          <FavoriteButton template={template} className="absolute right-3 top-3" />
          {template.isFeatured && <Badge className="absolute left-3 top-3 bg-brand-600 text-white shadow">Featured</Badge>}
        </div>

        <div className="flex flex-col">
          <h1 className="text-3xl font-black tracking-tight text-zinc-900 dark:text-zinc-50">{template.name}</h1>
          <p className="mt-2 text-zinc-600 dark:text-zinc-300">
            The classic <strong>{template.name}</strong> template, ready to remix. Open it in the editor, drop in your
            text, style it your way and download a fresh meme.
          </p>

          <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-xl bg-white p-3 ring-1 ring-zinc-200 dark:bg-zinc-900 dark:ring-zinc-800">
              <dt className="flex items-center gap-1 text-xs font-bold uppercase tracking-wide text-zinc-400">
                <MousePointerClick className="size-3.5" aria-hidden /> Times used
              </dt>
              <dd className="mt-0.5 text-lg font-extrabold tabular-nums text-zinc-900 dark:text-zinc-50">{formatCount(template.usageCount)}</dd>
            </div>
            <div className="rounded-xl bg-white p-3 ring-1 ring-zinc-200 dark:bg-zinc-900 dark:ring-zinc-800">
              <dt className="flex items-center gap-1 text-xs font-bold uppercase tracking-wide text-zinc-400">
                <Eye className="size-3.5" aria-hidden /> Views
              </dt>
              <dd className="mt-0.5 text-lg font-extrabold tabular-nums text-zinc-900 dark:text-zinc-50">{formatCount(template.viewCount)}</dd>
            </div>
            <div className="rounded-xl bg-white p-3 ring-1 ring-zinc-200 dark:bg-zinc-900 dark:ring-zinc-800">
              <dt className="text-xs font-bold uppercase tracking-wide text-zinc-400">Category</dt>
              <dd className="mt-0.5 font-bold text-zinc-900 dark:text-zinc-50">{template.category?.name ?? 'General'}</dd>
            </div>
            <div className="rounded-xl bg-white p-3 ring-1 ring-zinc-200 dark:bg-zinc-900 dark:ring-zinc-800">
              <dt className="text-xs font-bold uppercase tracking-wide text-zinc-400">Source</dt>
              <dd className="mt-0.5 font-bold capitalize text-zinc-900 dark:text-zinc-50">{template.source}</dd>
            </div>
          </dl>

          <div className="mt-5 flex flex-wrap gap-2">
            <Link to="/create/$slug" params={{ slug: template.slug }}>
              <Button size="lg">
                <PenSquare aria-hidden /> Use This Template
              </Button>
            </Link>
            {template.category && (
              <Link to="/templates" search={{ category: template.category.slug }}>
                <Button variant="secondary" size="lg">More {template.category.name} templates</Button>
              </Link>
            )}
          </div>

          <p className="mt-4 text-xs leading-relaxed text-zinc-400">
            Template images are provided by {template.source === 'imgflip' ? 'Imgflip' : 'the community'} and remain
            subject to their respective terms and the original creators&apos; rights. Your remixes with added text are yours to share.
          </p>
        </div>
      </div>

      {(related.data ?? []).length > 0 && (
        <section aria-label="Related templates">
          <h2 className="mb-3 text-lg font-extrabold tracking-tight text-zinc-900 dark:text-zinc-50">Related templates</h2>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {(related.data ?? []).map((t) => (
              <TemplateCard key={t.id} template={t} />
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
