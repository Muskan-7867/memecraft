import { useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from '@tanstack/react-router'
import { Home, PenSquare, Search } from 'lucide-react'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { ThemeToggle } from '#/components/layout/ThemeToggle'
import { APP_NAME } from '#/lib/config'
import { cn } from '#/lib/utils'

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <Link to="/" className="group flex items-center gap-2 shrink-0" aria-label={`${APP_NAME} home`}>
      <img
        src="/logo.png"
        alt={APP_NAME}
        className={cn(
          'object-contain transition-transform group-hover:scale-105',
          compact ? 'h-8 w-8' : 'h-9 w-auto',
        )}
      />
    </Link>
  )
}

const NAV_ITEMS = [
  { to: '/', label: 'Home', icon: Home, match: (p: string) => p === '/' },
  { to: '/create', label: 'Editor', icon: PenSquare, match: (p: string) => p.startsWith('/create') },
] as const

function Header() {
  const navigate = useNavigate()
  const pathname = useLocation({ select: (l) => l.pathname })
  const [q, setQ] = useState('')
  const [mobileSearch, setMobileSearch] = useState(false)

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    void navigate({ to: '/' })
  }

  return (
    <header className="sticky top-0 z-40 border-b border-neutral-200/80 bg-[#FAF9F6]/95 backdrop-blur-md dark:border-zinc-800 dark:bg-zinc-950/95">
      <div className="mx-auto flex h-15 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <Logo />

        <nav aria-label="Primary" className="hidden items-center gap-1 lg:flex">
          {NAV_ITEMS.map((item) => {
            const active = item.match(pathname)
            return (
              <Link
                key={item.to}
                to={item.to}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
                  active
                    ? 'bg-neutral-200/70 text-[#171717] dark:bg-zinc-800 dark:text-white'
                    : 'text-neutral-600 hover:bg-neutral-200/50 hover:text-[#171717] dark:text-zinc-300 dark:hover:bg-zinc-800/70 dark:hover:text-white',
                )}
              >
                {item.label}
              </Link>
            )
          })}
        </nav>

        <div className="flex items-center gap-2">
          <form onSubmit={submit} role="search" className="hidden md:block">
            <div className="relative w-48 lg:w-56">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-neutral-400"
                aria-hidden
              />
              <Input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search templates…"
                aria-label="Search templates"
                className="h-9 rounded-lg border-neutral-200 bg-white pl-8 text-xs placeholder:text-neutral-400 focus-visible:ring-[#FF6B35] dark:border-zinc-800 dark:bg-zinc-900"
              />
            </div>
          </form>

          <Button
            variant="ghost"
            size="icon"
            className="rounded-lg md:hidden"
            aria-label="Search templates"
            onClick={() => setMobileSearch((s) => !s)}
          >
            <Search className="size-4" aria-hidden />
          </Button>

          <ThemeToggle />

          <Button
            size="sm"
            className="hidden rounded-lg bg-[#FF6B35] px-3.5 font-semibold text-white hover:bg-[#ea5420] sm:inline-flex"
            onClick={() => void navigate({ to: '/create' })}
          >
            <PenSquare className="size-3.5" aria-hidden /> Create Meme
          </Button>
        </div>
      </div>

      {mobileSearch && (
        <form
          onSubmit={submit}
          role="search"
          className="border-t border-neutral-200 bg-white px-4 py-2.5 dark:border-zinc-800 dark:bg-zinc-950 md:hidden"
        >
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-neutral-400"
              aria-hidden
            />
            <Input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search templates…"
              aria-label="Search templates"
              className="rounded-lg pl-9"
            />
          </div>
        </form>
      )}
    </header>
  )
}

function Footer() {
  return (
    <footer className="border-t border-neutral-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-10 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="max-w-sm">
          <Logo />
          <p className="mt-2.5 text-xs leading-relaxed text-neutral-500 dark:text-zinc-400">
            Create memes in seconds — pick a template, add custom captions, and download instantly.
          </p>
        </div>

        <nav
          aria-label="Footer"
          className="flex flex-wrap gap-x-6 gap-y-2 text-sm font-medium text-neutral-600 dark:text-zinc-400"
        >
          <Link to="/" className="transition-colors hover:text-[#FF6B35]">
            Home
          </Link>
          <Link to="/create" className="transition-colors hover:text-[#FF6B35]">
            Meme Editor
          </Link>
        </nav>
      </div>
      <div className="border-t border-neutral-100 py-4 text-center text-xs text-neutral-500 dark:border-zinc-900 dark:text-zinc-500">
        © {new Date().getFullYear()} {APP_NAME}. All rights reserved.
      </div>
    </footer>
  )
}

function MobileNav() {
  const pathname = useLocation({ select: (l) => l.pathname })

  const item = (active: boolean) =>
    cn(
      'flex flex-1 flex-col items-center gap-0.5 rounded-lg py-1.5 text-[10px] font-semibold',
      active ? 'text-[#FF6B35]' : 'text-neutral-500 dark:text-zinc-400',
    )

  return (
    <nav
      aria-label="Mobile"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-neutral-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md dark:border-zinc-800 dark:bg-zinc-950/95 md:hidden"
    >
      <div className="mx-auto flex max-w-lg items-stretch gap-1 px-2 py-1.5">
        <Link to="/" className={item(pathname === '/')} aria-current={pathname === '/' ? 'page' : undefined}>
          <Home className="size-5" aria-hidden /> Home
        </Link>
        <Link to="/create" className={item(pathname.startsWith('/create'))}>
          <PenSquare className="size-5" aria-hidden /> Create Meme
        </Link>
      </div>
    </nav>
  )
}

export function AppLayout({ children }: { children: ReactNode }) {
  const pathname = useLocation({ select: (l) => l.pathname })
  const isEditor = pathname === '/' || pathname.startsWith('/create')

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF9F6] text-[#171717] dark:bg-zinc-950 dark:text-zinc-50">
      {!isEditor && <Header />}
      <main className={cn('mx-auto w-full flex-1', isEditor ? 'max-w-none px-0 py-0' : 'max-w-7xl px-4 pb-24 pt-6 sm:px-6 md:pb-12')}>
        {children}
      </main>
      {!isEditor && <Footer />}
      {!isEditor && <MobileNav />}
    </div>
  )
}
