import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Trash2 } from 'lucide-react'
import { AdminShell } from '#/components/layout/AdminShell'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '#/components/ui/card'
import { createCategory, deleteCategory } from '#/features/admin'
import { getCategories } from '#/features/users'
import { APP_NAME } from '#/lib/config'

export const Route = createFileRoute('/admin/categories')({
  head: () => ({ meta: [{ title: `Categories — ${APP_NAME}` }] }),
  component: AdminCategoriesPage,
})

function AdminCategoriesPage() {
  const queryClient = useQueryClient()
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [color, setColor] = useState('#7f4dff')

  const { data: categories } = useQuery({
    queryKey: ['categories'],
    queryFn: () => getCategories(),
  })

  const createMut = useMutation({
    mutationFn: () =>
      createCategory({
        data: { name: name.trim(), description: description.trim() || undefined, color },
      }),
    onSuccess: () => {
      setName('')
      setDescription('')
      void queryClient.invalidateQueries({ queryKey: ['categories'] })
    },
  })

  const deleteMut = useMutation({
    mutationFn: (id: string) => deleteCategory({ data: { id } }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['categories'] }),
  })

  return (
    <AdminShell title="Categories" subtitle="Create, organize, and manage meme categories.">
      <Card>
        <CardHeader>
          <CardTitle>Add Category</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (name.trim()) createMut.mutate()
            }}
            className="flex flex-wrap items-end gap-3"
          >
            <div className="min-w-[180px] flex-1">
              <label className="mb-1 block text-xs font-semibold text-zinc-500">Name</label>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Sci-Fi" required />
            </div>
            <div className="min-w-[220px] flex-1">
              <label className="mb-1 block text-xs font-semibold text-zinc-500">Description</label>
              <Input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Space, robots, and memes"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-500">Color</label>
              <input
                type="color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                className="h-10 w-12 cursor-pointer rounded-xl border border-zinc-200 bg-white p-1 dark:border-zinc-800 dark:bg-zinc-900"
              />
            </div>
            <Button type="submit" disabled={createMut.isPending} className="gap-1.5">
              <Plus className="h-4 w-4" />
              Create
            </Button>
          </form>
        </CardContent>
      </Card>

      <div className="divide-y divide-zinc-100 overflow-hidden rounded-2xl border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900">
        {(categories ?? []).map((cat) => (
          <div key={cat.id} className="flex items-center justify-between gap-3 p-4">
            <div className="flex items-center gap-3">
              <span
                className="h-4 w-4 rounded-full"
                style={{ backgroundColor: cat.color || '#7f4dff' }}
              />
              <div>
                <p className="font-bold">{cat.name}</p>
                {cat.description && <p className="text-xs text-zinc-500">{cat.description}</p>}
              </div>
            </div>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => deleteMut.mutate(cat.id)}
              aria-label={`Delete ${cat.name}`}
              className="text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        ))}
      </div>
    </AdminShell>
  )
}
