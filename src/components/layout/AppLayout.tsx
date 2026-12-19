import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import {
  Heart,
  Home,
  ImagePlus,
  LayoutGrid,
  LogOut,
  PenSquare,
  Search,
  Settings,
  Shield,
  TrendingUp,
  User,
} from 'lucide-react'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { Avatar } from '#/components/ui/avatar'
import { ThemeToggle } from '#/components/layout/ThemeToggle'
import { useCurrentUser } from '#/hooks/use-current-user'
import { signOut } from '#/lib/auth/auth-client'
import { APP_NAME } from '#/lib/config'
import { cn } from '#/lib/utils'

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <Link to="/" className="flex items-center gap-2.5" aria-label={`${APP_NAME} home`}>
  
      {!compact && (
        <span className="leading-none">
          <span className="block text-lg font-black tracking-tight text-zinc-900 dark:text-white">
            Meme<span className="text-brand-600 dark:text-brand-400">Craft</span>
          </span>
          <span className="mt-0.5 block text-[10px] font-semibold uppercase tracking-[0.18em] text-zinc-400">
            Meme generator
          </span>
        </span>
      )}
    </Link>
  )
}

const NAV_ITEMS = [
  { to: '/', label: 'Home', icon: Home, match: (p: string) => p === '/' },
  { to: '/templates', label: 'Templates', icon: LayoutGrid, match: (p: string) => p.startsWith('/templates') },
  { to: '/popular', label: 'Popular', icon: TrendingUp, match: (p: string) => p.startsWith('/popular') },
  // { to: '/categories', label: 'Categories', icon: Tags, match: (p: string) => p.startsWith('/categories') },
] as const

function UserMenu() {
  const { data: me } = useCurrentUser()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])

  if (!me) {
    return (
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="sm" onClick={() => void navigate({ to: '/login' })}>
          Log in
        </Button>
        <Button size="sm" className="hidden sm:inline-flex" onClick={() => void navigate({ to: '/register' })}>
          Get started
        </Button>
      </div>
    )
  }

  const logout = async () => {
    setOpen(false)
    await signOut()
    queryClient.clear()
    void navigate({ to: '/' })
  }

  const itemCls =
    'flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800'

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Account menu"
        onClick={() => setOpen((o) => !o)}
        className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
      >
        <Avatar src={me.image} name={me.name} size="md" />
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 z-50 mt-2 w-56 overflow-hidden rounded-2xl border border-zinc-200 bg-white p-1.5 shadow-xl dark:border-zinc-800 dark:bg-zinc-900"
        >
          <div className="border-b border-zinc-100 px-3 py-2 dark:border-zinc-800">
            <p className="truncate text-sm font-bold text-zinc-900 dark:text-zinc-50">{me.name}</p>
            <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">@{me.username}</p>
          </div>
          <button type="button" role="menuitem" className={itemCls} onClick={() => { setOpen(false); void navigate({ to: '/my-memes' }) }}>
            <ImagePlus className="size-4" aria-hidden /> My memes
          </button>
          <button type="button" role="menuitem" className={itemCls} onClick={() => { setOpen(false); void navigate({ to: '/favorites' }) }}>
            <Heart className="size-4" aria-hidden /> Favorite templates
          </button>
          <button type="button" role="menuitem" className={itemCls} onClick={() => { setOpen(false); void navigate({ to: '/settings' }) }}>
            <Settings className="size-4" aria-hidden /> Profile settings
          </button>
          {(me.role === 'ADMIN' || me.role === 'MODERATOR') && (
            <button type="button" role="menuitem" className={itemCls} onClick={() => { setOpen(false); void navigate({ to: '/admin' }) }}>
              <Shield className="size-4" aria-hidden /> Admin dashboard
            </button>
          )}
          <button type="button" role="menuitem" className={itemCls} onClick={() => void logout()}>
            <LogOut className="size-4" aria-hidden /> Log out
          </button>
        </div>
      )}
    </div>
  )
}

function Header() {
  const navigate = useNavigate()
  const pathname = useLocation({ select: (l) => l.pathname })
  const { data: me } = useCurrentUser()
  const [q, setQ] = useState('')
  const [mobileSearch, setMobileSearch] = useState(false)

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    void navigate({ to: '/templates', search: { q: q.trim() || undefined } })
  }

  return (
    <header className="sticky top-0 z-40 border-b border-zinc-200/80 bg-white/90 backdrop-blur-md dark:border-zinc-800/80 dark:bg-zinc-950/90">
      <div className="mx-auto grid h-16 max-w-7xl grid-cols-[auto_1fr_auto] items-center gap-3 px-4 sm:px-6 lg:px-8">
        <div className="justify-self-start">
          <Logo />
        </div>
        <nav aria-label="Primary" className="hidden items-center justify-center gap-1 justify-self-center md:flex">
          {NAV_ITEMS.map((item) => {
            const active = item.match(pathname)
            return (
              <Link
                key={item.to}
                to={item.to}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'rounded-full px-3.5 py-2 text-sm font-semibold transition-colors',
                  active
                    ? 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300'
                    : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white',
                )}
              >
                {item.label}
              </Link>
            )
          })}
        </nav>
        <div className="flex items-center gap-1 justify-self-end sm:gap-2">
          <form onSubmit={submit} role="search" className="hidden lg:block">
            <div className="relative w-44 lg:w-52 xl:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" aria-hidden />
              <Input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search templates…"
                aria-label="Search templates"
                className="h-10 rounded-full bg-zinc-100 pl-9 dark:bg-zinc-900"
              />
            </div>
          </form>
          <Button variant="ghost" size="icon" className="rounded-full lg:hidden" aria-label="Search templates" onClick={() => setMobileSearch((s) => !s)}>
            <Search aria-hidden />
          </Button>
          {me && (
            <Button
              variant="ghost"
              size="icon"
              className="hidden rounded-full sm:inline-flex"
              aria-label="Favorite templates"
              onClick={() => void navigate({ to: '/favorites' })}
            >
              <Heart aria-hidden />
            </Button>
          )}
          <ThemeToggle />
          <Button size="sm" className="hidden sm:inline-flex" onClick={() => void navigate({ to: '/create' })}>
            <PenSquare aria-hidden /> Create Meme
          </Button>
          <UserMenu />
        </div>
      </div>
      {mobileSearch && (
        <form onSubmit={submit} role="search" className="border-t border-zinc-200 px-4 py-2 dark:border-zinc-800 lg:hidden">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" aria-hidden />
            <Input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search templates…" aria-label="Search templates" className="pl-9" />
          </div>
        </form>
      )}
    </header>
  )
}

function Footer() {
  const headingCls = 'mb-2.5 text-xs font-bold uppercase tracking-wider text-zinc-400 dark:text-zinc-500'
  const linkCls =
    'block py-1 text-sm font-medium text-zinc-600 transition-colors hover:text-brand-600 dark:text-zinc-300 dark:hover:text-brand-300'

  return (
    <footer className="border-t border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:grid-cols-[1.5fr_1fr_1fr]">
        <div>
          <Logo />
          <p className="mt-3 max-w-sm text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
            Create memes in seconds — pick a template, add your text, and download your meme. Template images are
            provided via the Imgflip API; please respect the original creators&apos; rights.
          </p>
        </div>
        <nav aria-label="Explore">
          <h3 className={headingCls}>Explore</h3>
          <Link to="/templates" className={linkCls}>All Templates</Link>
          <Link to="/popular" className={linkCls}>Popular</Link>
          <Link to="/categories" className={linkCls}>Categories</Link>
        </nav>
        <nav aria-label="Create">
          <h3 className={headingCls}>Create</h3>
          <Link to="/create" className={linkCls}>Meme Editor</Link>
          <Link to="/my-memes" className={linkCls}>My Memes</Link>
          <Link to="/favorites" className={linkCls}>Favorites</Link>
        </nav>
      </div>
      <div className="border-t border-zinc-100 dark:border-zinc-800">
        <div className="mx-auto flex max-w-7xl flex-col gap-1 px-4 py-4 text-xs text-zinc-400 dark:text-zinc-500 sm:flex-row sm:items-center sm:justify-between">
          <span>© {new Date().getFullYear()} {APP_NAME}. Made for laughs.</span>
          <span>Template images provided by Imgflip</span>
        </div>
      </div>
      {/* Spacer so the fixed mobile bottom nav never covers the footer end */}
      <div className="h-16 md:hidden" aria-hidden="true" />
    </footer>
  )
}

function MobileNav() {
  const pathname = useLocation({ select: (l) => l.pathname })
  const { data: me } = useCurrentUser()

  const item = (active: boolean) =>
    cn(
      'flex flex-1 flex-col items-center gap-0.5 rounded-xl py-1.5 text-[10px] font-semibold',
      active ? 'text-brand-600 dark:text-brand-300' : 'text-zinc-500 dark:text-zinc-400',
    )

  return (
    <nav
      aria-label="Mobile"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-zinc-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md dark:border-zinc-800 dark:bg-zinc-950/95 md:hidden"
    >
      <div className="mx-auto flex max-w-lg items-stretch gap-1 px-2 py-1.5">
        <Link to="/" className={item(pathname === '/')} aria-current={pathname === '/' ? 'page' : undefined}>
          <Home className="size-5" aria-hidden /> Home
        </Link>
        <Link to="/templates" className={item(pathname.startsWith('/templates'))}>
          <LayoutGrid className="size-5" aria-hidden /> Templates
        </Link>
        <Link
          to="/create"
          aria-label="Create a meme"
          className="mx-1 flex h-11 w-11 shrink-0 items-center justify-center self-center rounded-2xl bg-brand-600 text-white shadow-lg shadow-brand-600/30"
        >
          <PenSquare className="size-5" aria-hidden />
        </Link>
        <Link to={me ? '/favorites' : '/login'} className={item(pathname.startsWith('/favorites'))}>
          <Heart className="size-5" aria-hidden /> Favorites
        </Link>
        <Link to={me ? '/settings' : '/login'} className={item(pathname.startsWith('/settings'))}>
          {me ? <Avatar src={me.image} name={me.name} className="size-5" /> : <User className="size-5" aria-hidden />}
          Profile
        </Link>
      </div>
    </nav>
  )
}

export function AppLayout({ children }: { children: ReactNode }) {
  const pathname = useLocation({ select: (l) => l.pathname })
  const isHome = pathname === '/'
  const isEditor = isHome || pathname.startsWith('/create')

  return (
    <div className="flex min-h-screen flex-col bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-50">
      {!isHome && <Header />}
      <main className={cn('mx-auto w-full flex-1', isEditor ? 'max-w-none px-0 py-0' : 'max-w-7xl px-4 pb-24 pt-5 sm:px-6 md:pb-10 lg:px-8')}>{children}</main>
      {!isEditor && <Footer />}
      {!isEditor && <MobileNav />}
    </div>
  )
}
