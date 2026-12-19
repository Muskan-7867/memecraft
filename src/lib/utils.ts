import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80)
}

export function uniqueSlug(base: string, suffix: string): string {
  const clean = slugify(base) || 'untitled'
  return suffix ? `${clean}-${suffix}` : clean
}

export function formatCount(n: number): string {
  if (!Number.isFinite(n)) return '0'
  const abs = Math.abs(n)
  if (abs >= 1_000_000) return `${trimNum(n / 1_000_000)}M`
  if (abs >= 1_000) return `${trimNum(n / 1_000)}K`
  return String(n)
}

function trimNum(n: number): string {
  const s = n.toFixed(1)
  return s.endsWith('.0') ? s.slice(0, -2) : s
}

export function timeAgo(date: Date | string): string {
  const then = typeof date === 'string' ? new Date(date).getTime() : date.getTime()
  const diff = Date.now() - then
  const sec = Math.floor(diff / 1000)
  if (sec < 60) return 'just now'
  const min = Math.floor(sec / 60)
  if (min < 60) return `${min}m ago`
  const hr = Math.floor(min / 60)
  if (hr < 24) return `${hr}h ago`
  const day = Math.floor(hr / 24)
  if (day < 30) return `${day}d ago`
  const mo = Math.floor(day / 30)
  if (mo < 12) return `${mo}mo ago`
  return `${Math.floor(mo / 12)}y ago`
}

export function formatDate(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
}

export function parseTags(input: string | string[]): string[] {
  const parts = Array.isArray(input) ? input : input.split(/[\s,]+/)
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of parts) {
    const tag = raw.trim().replace(/^#/, '').toLowerCase()
    if (!tag || tag.length > 40 || seen.has(tag)) continue
    seen.add(tag)
    out.push(tag)
    if (out.length >= 8) break
  }
  return out
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('')
}

export function APP_NAME(): string {
  // Client-safe branding (no secrets in VITE_ vars)
  return (import.meta.env?.VITE_APP_NAME as string | undefined) || 'MemeCraft'
}

export function APP_TAGLINE(): string {
  return (import.meta.env?.VITE_APP_TAGLINE as string | undefined) || 'A universe of memes'
}
