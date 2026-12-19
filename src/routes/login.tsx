import { useState } from 'react'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { Loader2, Lock, Mail } from 'lucide-react'
import { Logo } from '#/components/layout/AppLayout'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '#/components/ui/card'
import { authClient, signIn } from '#/lib/auth/auth-client'
import { APP_NAME, ENABLE_GOOGLE } from '#/lib/config'

export const Route = createFileRoute('/login')({
  head: () => ({ meta: [{ title: `Sign in — ${APP_NAME}` }] }),
  component: LoginPage,
})

function LoginPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setBusy(true)
    try {
      const res = await signIn.email({ email: email.trim(), password })
      if (res.error) {
        setError(res.error.message || 'Invalid email or password.')
        return
      }
      await queryClient.invalidateQueries({ queryKey: ['currentUser'] })
      void navigate({ to: '/' })
    } catch {
      setError('Unable to sign in right now. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  const onGoogle = async () => {
    setError(null)
    await authClient.signIn.social({ provider: 'google', callbackURL: '/' })
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-50 px-4 py-12 dark:bg-zinc-950">
      <div className="mb-6">
        <Logo />
      </div>
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="text-xl font-black">Welcome back</CardTitle>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Sign in to upload memes, vote, and join the conversation.
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
              {error}
            </div>
          )}

          <form onSubmit={onSubmit} className="space-y-3.5">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-zinc-500">
                Email
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                <Input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="pl-9"
                />
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                  Password
                </label>
                <Link
                  to="/forgot-password"
                  className="text-xs font-medium text-brand-600 hover:underline dark:text-brand-400"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                <Input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="pl-9"
                />
              </div>
            </div>

            <Button type="submit" disabled={busy} className="w-full">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Sign in'}
            </Button>
          </form>

          {ENABLE_GOOGLE && (
            <>
              <div className="relative py-1 text-center text-xs text-zinc-400">
                <span className="bg-white px-2 dark:bg-zinc-900">or</span>
              </div>
              <Button type="button" variant="outline" onClick={onGoogle} className="w-full">
                Continue with Google
              </Button>
            </>
          )}

          <p className="text-center text-sm text-zinc-500 dark:text-zinc-400">
            New to {APP_NAME}?{' '}
            <Link
              to="/register"
              className="font-semibold text-brand-600 hover:underline dark:text-brand-400"
            >
              Create an account
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
