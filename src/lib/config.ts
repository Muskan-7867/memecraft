/** Client-safe branding config (no secrets). */
export const APP_NAME = (import.meta.env?.VITE_APP_NAME as string | undefined) || 'MemeCraft'
export const APP_TAGLINE =
  (import.meta.env?.VITE_APP_TAGLINE as string | undefined) || 'Create memes in seconds'
export const APP_URL =
  (import.meta.env?.VITE_APP_URL as string | undefined) || 'http://localhost:3000'
export const ENABLE_GOOGLE = import.meta.env?.VITE_ENABLE_GOOGLE === 'true'
