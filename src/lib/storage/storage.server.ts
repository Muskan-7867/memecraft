import { createHash } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'

/**
 * Object-storage abstraction. Backend precedence:
 *   1. Custom media service (MEDIA_SERVICE_URL) — POST /media/upload/single/image|video
 *   2. Local development: files written to `.data/uploads/`, served by `/api/media/*`
 *
 * The same StoredObject shape is returned either way, so callers never know
 * (or care) which backend stored the bytes.
 *
 * Client-provided filenames/MIME types/URLs are NEVER trusted: callers pass
 * validated bytes + a server-detected mime type, and we generate the filename/key.
 */

export interface StoredObject {
  url: string
  key: string
  backend: 'media-service' | 'local'
  /** Present for videos uploaded via the media service (poster frame). */
  thumbnailUrl?: string | null
}

export function mediaServiceConfigured(): boolean {
  return Boolean(process.env.MEDIA_SERVICE_URL)
}

interface MediaServiceImageData {
  imageId?: string
  videoId?: string
  name?: string
  url?: string
  videoThumbnail?: string
}

/**
 * Upload bytes to the custom media service.
 * POST {MEDIA_SERVICE_URL}/media/upload/single/{image|video}
 * form: file + project (our storage prefix), header x-upload-secret.
 * Returns { url, key, thumbnailUrl? } from the service's `data` payload.
 */
async function storeViaMediaService(
  bytes: Uint8Array,
  mimeType: string,
  prefix: string,
  filename: string,
): Promise<StoredObject> {
  const base = (process.env.MEDIA_SERVICE_URL as string).replace(/\/$/, '')
  const isVideo = mimeType === 'video/mp4'
  const endpoint = `${base}/media/upload/single/${isVideo ? 'video' : 'image'}`

  const form = new FormData()
  form.append('file', new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], { type: mimeType }), filename)
  form.append('project', prefix)

  const headers: Record<string, string> = {}
  if (process.env.MEDIA_UPLOAD_SECRET) {
    headers['x-upload-secret'] = process.env.MEDIA_UPLOAD_SECRET
  }

  const res = await fetch(endpoint, { method: 'POST', headers, body: form })
  const json: any = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(json?.error || `Media upload failed (${res.status})`)
  }
  const data: MediaServiceImageData = (json?.data ?? json) as MediaServiceImageData
  if (!data?.url) {
    throw new Error('Media service response did not include a file URL.')
  }
  return {
    url: data.url,
    key: data.imageId ?? data.videoId ?? data.name ?? filename,
    backend: 'media-service',
    thumbnailUrl: isVideo ? data.videoThumbnail ?? null : null,
  }
}

export function localUploadDir(): string {
  return path.join(process.cwd(), '.data', 'uploads')
}

export function sha256Hex(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex')
}

function extForMime(mime: string): string {
  switch (mime) {
    case 'image/jpeg':
      return 'jpg'
    case 'image/png':
      return 'png'
    case 'image/webp':
      return 'webp'
    case 'image/gif':
      return 'gif'
    case 'video/mp4':
      return 'mp4'
    default:
      return 'bin'
  }
}

export async function storeObject(
  bytes: Uint8Array,
  mimeType: string,
  prefix = 'posts',
): Promise<StoredObject> {
  const hash = sha256Hex(bytes)
  const key = `${prefix}/${hash.slice(0, 2)}/${hash}.${extForMime(mimeType)}`
  const filename = `${hash}.${extForMime(mimeType)}`

  if (mediaServiceConfigured()) {
    return storeViaMediaService(bytes, mimeType, prefix, filename)
  }

  const dir = path.join(localUploadDir(), prefix, hash.slice(0, 2))
  await mkdir(dir, { recursive: true })
  await writeFile(path.join(dir, filename), bytes)
  return { url: `/api/media/${prefix}/${hash.slice(0, 2)}/${filename}`, key, backend: 'local' }
}

export { extForMime }
