import { useEffect, useRef, useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Camera, CheckCircle2, Loader2, Save } from 'lucide-react'
import { Avatar } from '#/components/ui/avatar'
import { Button } from '#/components/ui/button'
import { Input, Textarea } from '#/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '#/components/ui/card'
import { updateProfile } from '#/features/users'
import { useCurrentUser } from '#/hooks/use-current-user'
import { APP_NAME } from '#/lib/config'

export const Route = createFileRoute('/settings')({
  head: () => ({ meta: [{ title: `Settings — ${APP_NAME}` }] }),
  component: SettingsPage,
})

function SettingsPage() {
  const { data: me, isLoading } = useCurrentUser()
  const queryClient = useQueryClient()
  const [name, setName] = useState('')
  const [username, setUsername] = useState('')
  const [bio, setBio] = useState('')
  const [image, setImage] = useState('')
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const [avatarBusy, setAvatarBusy] = useState(false)

  const uploadAvatar = async (file: File | null) => {
    if (!file) return
    setAvatarBusy(true)
    setError(null)
    try {
      const fd = new FormData()
      fd.append('file', file)
      fd.append('purpose', 'avatar')
      const res = await fetch('/api/upload', { method: 'POST', body: fd, credentials: 'include' })
      const json = await res.json().catch(() => ({}))
      if (!res.ok || !json.url) throw new Error(json.error || 'Avatar upload failed.')
      setImage(json.url)
      void queryClient.invalidateQueries({ queryKey: ['me'] })
      void queryClient.invalidateQueries({ queryKey: ['currentUser'] })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Avatar upload failed.')
    } finally {
      setAvatarBusy(false)
    }
  }

  useEffect(() => {
    if (!me) return
    setName(me.name)
    setUsername(me.username)
    setBio(me.bio || '')
    setImage(me.image || '')
  }, [me])

  const mutation = useMutation({
    mutationFn: () =>
      updateProfile({
        data: {
          name: name.trim(),
          username: username.trim().toLowerCase(),
          bio: bio.trim() || undefined,
          image: image.trim() || undefined,
        },
      }),
    onSuccess: () => {
      setError(null)
      setSaved(true)
      void queryClient.invalidateQueries({ queryKey: ['currentUser'] })
      setTimeout(() => setSaved(false), 2500)
    },
    onError: (err: any) => {
      setError(err?.message || 'Failed to update profile.')
    },
  })

  return (
    <>
      {!isLoading && !me ? (
        <div className="rounded-2xl border border-zinc-200 bg-white p-8 text-center dark:border-zinc-800 dark:bg-zinc-900">
          <h1 className="text-lg font-bold">Sign in to edit your settings</h1>
          <Link to="/login" className="mt-4 inline-block">
            <Button>Sign in</Button>
          </Link>
        </div>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle className="text-xl font-black">Profile Settings</CardTitle>
            <p className="text-sm text-zinc-500">Update your public creator identity.</p>
          </CardHeader>
          <CardContent className="space-y-4">
            {me && (
              <div className="flex items-center gap-4">
                <Avatar src={image || me.image} name={name || me.name} size="lg" />
                <div className="text-xs text-zinc-500">
                  <p className="font-semibold text-zinc-900 dark:text-zinc-100">{me.email}</p>
                  <p>Role: {me.role}</p>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="sr-only"
                    aria-label="Upload avatar image"
                    onChange={(e) => void uploadAvatar(e.target.files?.[0] ?? null)}
                  />
                  <Button type="button" variant="secondary" size="sm" className="mt-1.5" onClick={() => fileRef.current?.click()} disabled={avatarBusy}>
                    {avatarBusy ? <Loader2 className="animate-spin" aria-hidden /> : <Camera aria-hidden />}
                    Upload photo
                  </Button>
                </div>
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                {error}
              </div>
            )}
            {saved && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-sm text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4" />
                Profile saved!
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault()
                mutation.mutate()
              }}
              className="space-y-4"
            >
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-500">
                  Display Name
                </label>
                <Input value={name} onChange={(e) => setName(e.target.value)} required />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-500">
                  Username
                </label>
                <Input
                  value={username}
                  onChange={(e) => setUsername(e.target.value.toLowerCase())}
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-500">
                  Avatar URL
                </label>
                <Input
                  value={image}
                  onChange={(e) => setImage(e.target.value)}
                  placeholder="https://..."
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-500">
                  Bio
                </label>
                <Textarea
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Tell the community about your memes..."
                  maxLength={280}
                />
              </div>
              <Button type="submit" disabled={mutation.isPending} className="gap-2">
                {mutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                Save changes
              </Button>
            </form>
          </CardContent>
        </Card>
      )}
    </>
  )
}
