import { useRef, useState } from 'react'
import { Link, createFileRoute } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Archive, ArchiveRestore, ImagePlus, Loader2, Pencil, Search, Star, Trash2 } from 'lucide-react'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { Skeleton } from '#/components/ui/skeleton'
import { AdminShell } from '#/components/layout/AdminShell'
import { createAdminTemplate, deleteAdminTemplate, listAdminTemplates, updateAdminTemplate } from '#/features/admin'
import { getCategories } from '#/features/users'
import { formatCount } from '#/lib/utils'

export const Route = createFileRoute('/admin/templates')({
  component: AdminTemplates,
})

interface FormState {
  name: string
  imageUrl: string
  width: string
  height: string
  boxCount: string
  categoryId: string
  isFeatured: boolean
}

const EMPTY: FormState = { name: '', imageUrl: '', width: '', height: '', boxCount: '2', categoryId: '', isFeatured: false }

function AdminTemplates() {
  const queryClient = useQueryClient()
  const fileRef = useRef<HTMLInputElement>(null)
  const [q, setQ] = useState('')
  const [offset, setOffset] = useState(0)
  const [form, setForm] = useState<FormState>(EMPTY)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const limit = 30

  const list = useQuery({
    queryKey: ['admin-templates', q, offset],
    queryFn: () => listAdminTemplates({ data: { q: q || undefined, limit, offset } }),
    staleTime: 15_000,
  })
  const cats = useQuery({ queryKey: ['categories'], queryFn: () => getCategories(), staleTime: 5 * 60_000 })

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin-templates'] })
    void queryClient.invalidateQueries({ queryKey: ['template-analytics'] })
    void queryClient.invalidateQueries({ queryKey: ['home-sections'] })
    void queryClient.invalidateQueries({ queryKey: ['templates'] })
  }

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        name: form.name.trim(),
        imageUrl: form.imageUrl.trim(),
        width: form.width ? Number(form.width) : undefined,
        height: form.height ? Number(form.height) : undefined,
        boxCount: Number(form.boxCount) || 2,
        categoryId: form.categoryId || null,
        isFeatured: form.isFeatured,
      }
      if (editingId) return updateAdminTemplate({ data: { id: editingId, ...payload } })
      return createAdminTemplate({ data: payload })
    },
    onSuccess: () => {
      setForm(EMPTY)
      setEditingId(null)
      setError(null)
      invalidate()
    },
    onError: () => setError('Could not save template. Check the fields and try again.'),
  })

  const updateMutation = useMutation({
    mutationFn: (input: any) => updateAdminTemplate({ data: input }),
    onSuccess: invalidate,
    onError: () => setError('Action failed (admins only).'),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteAdminTemplate({ data: { id } }),
    onSuccess: invalidate,
    onError: () => setError('Could not delete template (admins only).'),
  })

  const uploadImage = async (file: File | null) => {
    if (!file) return
    setUploading(true)
    setError(null)
    try {
      const fd = new FormData()
      fd.append('file', file)
      fd.append('purpose', 'template')
      const res = await fetch('/api/upload', { method: 'POST', body: fd, credentials: 'include' })
      const json = await res.json().catch(() => ({}))
      if (!res.ok || !json.url) throw new Error(json.error || 'Upload failed.')
      setForm((f) => ({ ...f, imageUrl: json.url }))
      if (!f_name()) setForm((f) => ({ ...f, name: file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ') }))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Upload failed.')
    } finally {
      setUploading(false)
    }
    function f_name() {
      return form.name.trim().length > 0
    }
  }

  const startEdit = (t: any) => {
    setEditingId(t.id)
    setForm({
      name: t.name,
      imageUrl: t.imageUrl,
      width: t.width ? String(t.width) : '',
      height: t.height ? String(t.height) : '',
      boxCount: String(t.boxCount),
      categoryId: t.category?.id ?? '',
      isFeatured: t.isFeatured,
    })
    setError(null)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const items = list.data?.items ?? []
  const total = list.data?.total ?? 0

  return (
    <AdminShell title="Template Management" subtitle="Add custom templates, curate metadata, feature or archive library entries.">
      <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="sr-only" aria-label="Upload template image" onChange={(e) => void uploadImage(e.target.files?.[0] ?? null)} />

      <form
        className="mb-5 space-y-3 rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
        onSubmit={(e) => {
          e.preventDefault()
          if (!form.name.trim() || !form.imageUrl.trim()) return setError('Name and image URL are required.')
          saveMutation.mutate()
        }}
        aria-label={editingId ? 'Edit template' : 'Add template'}
      >
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-bold text-zinc-900 dark:text-zinc-50">{editingId ? 'Edit template' : 'Add a custom template'}</h3>
          <Button type="button" variant="secondary" size="sm" className="ml-auto" onClick={() => fileRef.current?.click()} disabled={uploading}>
            {uploading ? <Loader2 className="animate-spin" aria-hidden /> : <ImagePlus aria-hidden />} Upload image file
          </Button>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="tpl-name" className="mb-1 block text-sm font-semibold text-zinc-700 dark:text-zinc-200">Name *</label>
            <Input id="tpl-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="My custom template" />
          </div>
          <div>
            <label htmlFor="tpl-cat" className="mb-1 block text-sm font-semibold text-zinc-700 dark:text-zinc-200">Category</label>
            <select id="tpl-cat" value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })} className="h-10 w-full rounded-xl border border-zinc-300 bg-white px-2 text-sm dark:border-zinc-700 dark:bg-zinc-900">
              <option value="">Uncategorized</option>
              {(cats.data ?? []).map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="tpl-url" className="mb-1 block text-sm font-semibold text-zinc-700 dark:text-zinc-200">Image URL *</label>
            <Input id="tpl-url" value={form.imageUrl} onChange={(e) => setForm({ ...form, imageUrl: e.target.value })} placeholder="https://… or upload a file above" />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label htmlFor="tpl-w" className="mb-1 block text-sm font-semibold text-zinc-700 dark:text-zinc-200">Width</label>
              <Input id="tpl-w" type="number" min={1} value={form.width} onChange={(e) => setForm({ ...form, width: e.target.value })} placeholder="800" />
            </div>
            <div>
              <label htmlFor="tpl-h" className="mb-1 block text-sm font-semibold text-zinc-700 dark:text-zinc-200">Height</label>
              <Input id="tpl-h" type="number" min={1} value={form.height} onChange={(e) => setForm({ ...form, height: e.target.value })} placeholder="600" />
            </div>
            <div>
              <label htmlFor="tpl-boxes" className="mb-1 block text-sm font-semibold text-zinc-700 dark:text-zinc-200">Text boxes</label>
              <Input id="tpl-boxes" type="number" min={0} max={20} value={form.boxCount} onChange={(e) => setForm({ ...form, boxCount: e.target.value })} />
            </div>
          </div>
          <label className="flex items-center gap-2 self-end pb-2 text-sm font-semibold text-zinc-700 dark:text-zinc-200">
            <input type="checkbox" checked={form.isFeatured} onChange={(e) => setForm({ ...form, isFeatured: e.target.checked })} className="size-4 accent-violet-600" />
            <Star className="size-4 text-pop-500" aria-hidden /> Featured on homepage
          </label>
        </div>
        {form.imageUrl && (
          <div className="overflow-hidden rounded-xl ring-1 ring-zinc-200 dark:ring-zinc-800">
            <img src={form.imageUrl} alt="Template preview" className="max-h-44 w-full object-contain bg-zinc-50 dark:bg-zinc-800" />
          </div>
        )}
        {error && <p role="alert" className="text-sm font-medium text-red-600 dark:text-red-400">{error}</p>}
        <div className="flex gap-2">
          <Button type="submit" disabled={saveMutation.isPending || uploading}>
            {saveMutation.isPending ? <Loader2 className="animate-spin" aria-hidden /> : <ImagePlus aria-hidden />}
            {editingId ? 'Save changes' : 'Add template'}
          </Button>
          {editingId && (
            <Button type="button" variant="secondary" onClick={() => { setEditingId(null); setForm(EMPTY); setError(null) }}>
              Cancel edit
            </Button>
          )}
        </div>
      </form>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative w-full max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" aria-hidden />
          <Input value={q} onChange={(e) => { setQ(e.target.value); setOffset(0) }} placeholder="Search templates…" aria-label="Search templates" className="pl-9" />
        </div>
        <span className="text-sm text-zinc-400">{formatCount(total)} templates</span>
      </div>

      {list.isPending ? (
        <div className="space-y-2" aria-label="Loading templates">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-20 rounded-2xl" />
          ))}
        </div>
      ) : list.isError ? (
        <p role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center text-sm font-medium text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
          Could not load templates.
        </p>
      ) : !items.length ? (
        <p className="rounded-2xl border border-dashed border-zinc-300 bg-white/70 p-8 text-center text-sm text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900/60 dark:text-zinc-400">
          No templates match. Sync Imgflip from Template Sources or add a custom one above.
        </p>
      ) : (
        <ul className="space-y-2">
          {items.map((t: any) => (
            <li key={t.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-zinc-200 bg-white p-3 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
              <img src={t.imageUrl} alt="" loading="lazy" className="h-14 w-14 shrink-0 rounded-xl object-cover" />
              <div className="min-w-0 flex-1">
                <Link to="/templates/$slug" params={{ slug: t.slug }} className="block truncate font-bold text-zinc-900 hover:text-brand-600 dark:text-zinc-50 dark:hover:text-brand-300">
                  {t.name}
                </Link>
                <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                  /{t.slug} · {t.source} · {t.category?.name ?? 'Uncategorized'} · {formatCount(t.usageCount)} uses · {formatCount(t.viewCount)} views
                </p>
                <div className="mt-1 flex flex-wrap gap-1">
                  <Badge variant={t.isActive ? 'success' : 'secondary'}>{t.isActive ? 'Active' : 'Archived'}</Badge>
                  {t.isFeatured && <Badge variant="default">Featured</Badge>}
                </div>
              </div>
              <div className="flex shrink-0 flex-wrap gap-1.5">
                <Button size="sm" variant={t.isFeatured ? 'default' : 'secondary'} onClick={() => updateMutation.mutate({ id: t.id, isFeatured: !t.isFeatured })} disabled={updateMutation.isPending}>
                  <Star aria-hidden /> {t.isFeatured ? 'Featured' : 'Feature'}
                </Button>
                <Button size="sm" variant="outline" onClick={() => startEdit(t)}>
                  <Pencil aria-hidden /> Edit
                </Button>
                {t.isActive ? (
                  <Button size="sm" variant="secondary" onClick={() => updateMutation.mutate({ id: t.id, isActive: false })} disabled={updateMutation.isPending}>
                    <Archive aria-hidden /> Archive
                  </Button>
                ) : (
                  <Button size="sm" variant="secondary" onClick={() => updateMutation.mutate({ id: t.id, isActive: true })} disabled={updateMutation.isPending}>
                    <ArchiveRestore aria-hidden /> Restore
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => {
                    if (window.confirm(`Permanently delete "${t.name}"? Saved projects keep their rendered image.`)) deleteMutation.mutate(t.id)
                  }}
                  disabled={deleteMutation.isPending}
                >
                  <Trash2 aria-hidden /> Delete
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-4 flex items-center justify-between text-sm text-zinc-500 dark:text-zinc-400">
        <span>Page {Math.floor(offset / limit) + 1}</span>
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" disabled={offset === 0 || list.isFetching} onClick={() => setOffset((o) => Math.max(0, o - limit))}>Previous</Button>
          <Button variant="secondary" size="sm" disabled={offset + limit >= total || list.isFetching} onClick={() => setOffset((o) => o + limit)}>Next</Button>
        </div>
      </div>
      <p className="text-xs text-zinc-400">Custom template images are stored in object storage, never in the database.</p>
    </AdminShell>
  )
}
