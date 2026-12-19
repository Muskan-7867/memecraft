import { cacheGet, cacheSet } from '#/lib/cache/cache.server'

/**
 * External provider adapters. All credentials stay server-side; failures are
 * swallowed into `{ configured/items: [] }` shapes so the platform keeps
 * working when a provider is down or unconfigured.
 */

export interface ImgflipTemplate {
  id: string
  name: string
  url: string
  width: number
  height: number
  boxCount: number
}

export interface GifItem {
  id: string
  title: string
  url: string
  previewUrl: string
  width: number
  height: number
  sourceUrl: string | null
  provider: 'giphy'
}

export interface RedditMemeItem {
  id: string
  title: string
  url: string
  previewUrl: string
  subreddit: string
  author: string
  postLink: string
  ups: number
  nsfw: boolean
  spoiler: boolean
  provider: 'meme-api'
}

const IMGFLIP_TTL = 3600 // 1h
const GIPHY_TTL = 300 // 5m
const MEME_API_TTL = 180 // 3m

export const CATEGORY_SUBREDDIT_MAP: Record<string, string> = {
  funny: 'funny',
  gaming: 'pcmasterrace',
  anime: 'animemes',
  tech: 'ProgrammerHumor',
  animals: 'Catmemes',
  'work-life': 'me_irl',
  'movies-tv': 'PrequelMemes',
  wholesome: 'wholesomememes',
}

export function subredditForCategory(categorySlug: string): string {
  const key = categorySlug.trim().toLowerCase()
  return CATEGORY_SUBREDDIT_MAP[key] || 'memes'
}

const memeApiHealth = {
  failures: 0,
  lastError: null as string | null,
}

// --- Imgflip (public, no key) ------------------------------------------------
export async function fetchImgflipTemplates(): Promise<ImgflipTemplate[]> {
  const cached = await cacheGet<ImgflipTemplate[]>('provider:imgflip:templates')
  if (cached) return cached
  try {
    const endpoint = process.env.IMGFLIP_API_BASE_URL || 'https://api.imgflip.com/get_memes'
    const res = await fetch(endpoint, {
      headers: { accept: 'application/json' },
    })
    if (!res.ok) return []
    const json: any = await res.json()
    const memes: any[] = Array.isArray(json?.data?.memes) ? json.data.memes : []
    const items: ImgflipTemplate[] = memes.map((m) => ({
      id: String(m.id),
      name: String(m.name ?? 'Meme template'),
      url: String(m.url ?? ''),
      width: Number(m.width ?? 0),
      height: Number(m.height ?? 0),
      boxCount: Number(m.box_count ?? 2),
    }))
    await cacheSet('provider:imgflip:templates', items, IMGFLIP_TTL)
    return items
  } catch {
    return []
  }
}

// --- GIPHY (official API, key server-side only) ------------------------------
export function giphyConfigured(): boolean {
  return Boolean(process.env.GIPHY_API_KEY)
}

function mapGiphy(json: any): GifItem[] {
  const data: any[] = Array.isArray(json?.data) ? json.data : []
  return data
    .map((g: any) => ({
      id: String(g.id),
      title: String(g.title || 'GIF'),
      url: String(g.images?.original?.url ?? g.images?.downsized_large?.url ?? ''),
      previewUrl: String(g.images?.fixed_width_downsampled?.url ?? g.images?.fixed_width?.url ?? ''),
      width: Number(g.images?.original?.width ?? 0),
      height: Number(g.images?.original?.height ?? 0),
      sourceUrl: g.url ? String(g.url) : null,
      provider: 'giphy' as const,
    }))
    .filter((g) => g.url)
}

export async function fetchGiphyTrending(limit = 24): Promise<GifItem[]> {
  if (!giphyConfigured()) return []
  const key = `provider:giphy:trending:${limit}`
  const cached = await cacheGet<GifItem[]>(key)
  if (cached) return cached
  try {
    const url = new URL('https://api.giphy.com/v1/gifs/trending')
    url.searchParams.set('api_key', process.env.GIPHY_API_KEY as string)
    url.searchParams.set('limit', String(limit))
    url.searchParams.set('rating', 'pg-13')
    const res = await fetch(url, { headers: { accept: 'application/json' } })
    if (!res.ok) return []
    const items = mapGiphy(await res.json())
    await cacheSet(key, items, GIPHY_TTL)
    return items
  } catch {
    return []
  }
}

export async function searchGiphy(query: string, limit = 24): Promise<GifItem[]> {
  if (!giphyConfigured() || !query.trim()) return []
  const key = `provider:giphy:search:${query.toLowerCase()}:${limit}`
  const cached = await cacheGet<GifItem[]>(key)
  if (cached) return cached
  try {
    const url = new URL('https://api.giphy.com/v1/gifs/search')
    url.searchParams.set('api_key', process.env.GIPHY_API_KEY as string)
    url.searchParams.set('q', query)
    url.searchParams.set('limit', String(limit))
    url.searchParams.set('rating', 'pg-13')
    const res = await fetch(url, { headers: { accept: 'application/json' } })
    if (!res.ok) return []
    const items = mapGiphy(await res.json())
    await cacheSet(key, items, GIPHY_TTL)
    return items
  } catch {
    return []
  }
}

// --- Meme API (ready-made memes from Reddit via meme-api.com) --------------
export async function fetchMemeApiMemes(options?: {
  subreddit?: string
  count?: number
}): Promise<RedditMemeItem[]> {
  const count = Math.min(Math.max(options?.count ?? 20, 1), 50)
  const sub = (options?.subreddit || '').trim().replace(/[^a-zA-Z0-9_]/g, '')
  const cacheKey = `provider:meme-api:${sub || 'all'}:${count}`
  const cached = await cacheGet<RedditMemeItem[]>(cacheKey)
  if (cached) return cached

  const endpoint = sub
    ? `https://meme-api.com/gimme/${encodeURIComponent(sub)}/${count}`
    : `https://meme-api.com/gimme/${count}`

  try {
    const res = await fetch(endpoint, {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(8000),
    })
    if (!res.ok) {
      memeApiHealth.failures += 1
      memeApiHealth.lastError = `HTTP ${res.status}`
      return []
    }
    const json: any = await res.json()
    const rawList: any[] = Array.isArray(json?.memes) ? json.memes : json?.url ? [json] : []
    const items: RedditMemeItem[] = rawList
      .filter((m) => m && m.url && !m.nsfw && !m.spoiler)
      .map((m) => {
        const previews: string[] = Array.isArray(m.preview) ? m.preview : []
        const postLink = String(m.postLink ?? '')
        const idMatch = postLink.split('/').filter(Boolean).pop() || String(m.url)
        return {
          id: idMatch,
          title: String(m.title ?? 'Reddit Meme'),
          url: String(m.url),
          previewUrl: previews[previews.length - 1] || String(m.url),
          subreddit: String(m.subreddit ?? sub ?? 'memes'),
          author: String(m.author ?? 'redditor'),
          postLink,
          ups: Number(m.ups ?? 0),
          nsfw: Boolean(m.nsfw),
          spoiler: Boolean(m.spoiler),
          provider: 'meme-api' as const,
        }
      })

    memeApiHealth.lastError = null
    await cacheSet(cacheKey, items, MEME_API_TTL)
    return items
  } catch (err: any) {
    memeApiHealth.failures += 1
    memeApiHealth.lastError = err?.message || 'Fetch failed'
    return []
  }
}

export async function fetchMemesByCategory(
  categorySlug: string,
  count = 12,
): Promise<RedditMemeItem[]> {
  const subreddit = subredditForCategory(categorySlug)
  const items = await fetchMemeApiMemes({ subreddit, count })
  if (items.length > 0) return items
  // Fallback to r/memes if the specific subreddit had no eligible items
  if (subreddit !== 'memes') {
    return fetchMemeApiMemes({ subreddit: 'memes', count })
  }
  return []
}

// --- Reddit (optional direct ingestion adapter, DISABLED by default) ---------
/**
 * Direct Reddit republication is intentionally NOT enabled: it requires commercial
 * permission from Reddit. For ready-made Reddit meme discovery, MemeCraft uses
 * the Meme API (`https://meme-api.com/gimme`) above.
 */
export function redditProviderStatus(): { enabled: boolean; note: string } {
  return {
    enabled: process.env.REDDIT_PROVIDER_ENABLED === 'true',
    note: 'Direct Reddit ingestion disabled; discovery uses Meme API (meme-api.com).',
  }
}

export async function fetchRedditMemes(): Promise<never[]> {
  return []
}

// --- Provider status for the admin dashboard (no secrets exposed) ------------
export async function providerStatus() {
  return {
    memeApi: {
      name: 'Meme API (Reddit)',
      configured: true,
      enabled: true,
      failures: memeApiHealth.failures,
      lastError: memeApiHealth.lastError,
      note: 'https://meme-api.com/gimme (ready-made memes from Reddit)',
    },
    imgflip: {
      name: 'Imgflip',
      configured: true,
      enabled: true,
      note: 'Public template API (no key required)',
    },
    giphy: {
      name: 'GIPHY',
      configured: giphyConfigured(),
      enabled: giphyConfigured(),
      note: giphyConfigured() ? 'API key present (server-side only)' : 'Set GIPHY_API_KEY to enable',
    },
    reddit: {
      name: 'Reddit Direct',
      configured: redditProviderStatus().enabled,
      enabled: redditProviderStatus().enabled,
      note: redditProviderStatus().note,
    },
  }
}
