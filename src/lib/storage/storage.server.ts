import { createHash } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'

/**
 * Object-storage abstraction.
 *
 * Production: Cloudflare R2 (S3-compatible) when R2_* env vars are set.
 * Local development: files are written to `.data/uploads/` and served by the
 * `/api/media/$filename` route. The same StoredObject shape is returned either
 * way, so callers never know (or care) which backend stored the bytes.
 *
 * Client-provided filenames/MIME types/URLs are NEVER trusted: callers pass
 * validated bytes + a server-detected mime type, and we generate the key.
 */

export interface StoredObject {
  url: string
  key: string
  backend: 'r2' | 'local'
}

export function r2Configured(): boolean {
  return Boolean(
    process.env.R2_ENDPOINT &&
      process.env.R2_ACCESS_KEY_ID &&
      process.env.R2_SECRET_ACCESS_KEY &&
      process.env.R2_BUCKET_NAME,
  )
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

  if (r2Configured()) {
    const { S3Client, PutObjectCommand } = await import('@aws-sdk/client-s3')
    const client = new S3Client({
      region: 'auto',
      endpoint: process.env.R2_ENDPOINT,
      credentials: {
        accessKeyId: process.env.R2_ACCESS_KEY_ID as string,
        secretAccessKey: process.env.R2_SECRET_ACCESS_KEY as string,
      },
    })
    await client.send(
      new PutObjectCommand({
        Bucket: process.env.R2_BUCKET_NAME,
        Key: key,
        Body: bytes,
        ContentType: mimeType,
        CacheControl: 'public, max-age=31536000, immutable',
      }),
    )
    const publicBase = (process.env.R2_PUBLIC_URL || '').replace(/\/$/, '')
    const url = publicBase ? `${publicBase}/${key}` : `${process.env.R2_ENDPOINT}/${process.env.R2_BUCKET_NAME}/${key}`
    return { url, key, backend: 'r2' }
  }

  const dir = path.join(localUploadDir(), prefix, hash.slice(0, 2))
  await mkdir(dir, { recursive: true })
  const filename = `${hash}.${extForMime(mimeType)}`
  await writeFile(path.join(dir, filename), bytes)
  return { url: `/api/media/${prefix}/${hash.slice(0, 2)}/${filename}`, key, backend: 'local' }
}

/**
 * Presigned direct-upload URL (R2 only). Returns null when using local storage,
 * in which case clients POST the file to `/api/upload` instead.
 */
export async function createPresignedPutUrl(
  key: string,
  mimeType: string,
  expiresInSeconds = 600,
): Promise<string | null> {
  if (!r2Configured()) return null
  const { S3Client, PutObjectCommand } = await import('@aws-sdk/client-s3')
  const { getSignedUrl } = await import('@aws-sdk/s3-request-presigner')
  const client = new S3Client({
    region: 'auto',
    endpoint: process.env.R2_ENDPOINT,
    credentials: {
      accessKeyId: process.env.R2_ACCESS_KEY_ID as string,
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY as string,
    },
  })
  return getSignedUrl(
    client,
    new PutObjectCommand({
      Bucket: process.env.R2_BUCKET_NAME,
      Key: key,
      ContentType: mimeType,
      CacheControl: 'public, max-age=31536000, immutable',
    }),
    { expiresIn: expiresInSeconds },
  )
}

export { extForMime }
