import sharp from 'sharp'

/**
 * Magic-byte sniffing + image processing. We never trust the client's claimed
 * MIME type — the bytes decide.
 */

export type DetectedMedia =
  | { kind: 'image'; mimeType: string; isGif: boolean }
  | { kind: 'video'; mimeType: 'video/mp4'; isGif: false }

const LIMITS = {
  imageBytes: 15 * 1024 * 1024, // 15 MB
  videoBytes: 60 * 1024 * 1024, // 60 MB
  maxDimension: 4096,
}

export { LIMITS }

export function detectMedia(bytes: Uint8Array): DetectedMedia | null {
  if (bytes.length < 12) return null
  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { kind: 'image', mimeType: 'image/jpeg', isGif: false }
  }
  // PNG: 89 50 4E 47
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return { kind: 'image', mimeType: 'image/png', isGif: false }
  }
  const ascii = (from: number, to: number) =>
    String.fromCharCode(...bytes.subarray(from, to))
  // WebP: RIFF....WEBP
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') {
    return { kind: 'image', mimeType: 'image/webp', isGif: false }
  }
  // GIF: GIF87a / GIF89a
  const gifSig = ascii(0, 6)
  if (gifSig === 'GIF87a' || gifSig === 'GIF89a') {
    return { kind: 'image', mimeType: 'image/gif', isGif: true }
  }
  // MP4: ....ftyp
  if (ascii(4, 8) === 'ftyp') {
    return { kind: 'video', mimeType: 'video/mp4', isGif: false }
  }
  return null
}

export interface ProcessedImage {
  bytes: Buffer
  mimeType: string
  width: number
  height: number
  thumbnail: Buffer | null
}

/**
 * Re-encode still images through Sharp (strips EXIF/metadata, bounds size).
 * GIFs are passed through untouched to preserve animation; we only read metadata.
 */
export async function processImage(bytes: Uint8Array, detected: DetectedMedia): Promise<ProcessedImage> {
  if (detected.kind !== 'image') throw new Error('processImage called for non-image')
  const meta = await sharp(bytes).metadata()

  if (detected.isGif) {
    return {
      bytes: Buffer.from(bytes),
      mimeType: 'image/gif',
      width: meta.width ?? null,
      height: meta.height ?? null,
      thumbnail: null,
    } as ProcessedImage
  }

  const pipeline = sharp(bytes, { failOn: 'none' }).rotate() // honor EXIF orientation, then strip all metadata
  if (meta.width && meta.width > LIMITS.maxDimension) pipeline.resize({ width: LIMITS.maxDimension })
  if (meta.height && meta.height > LIMITS.maxDimension) pipeline.resize({ height: LIMITS.maxDimension })

  const out = await pipeline.webp({ quality: 82 }).toBuffer({ resolveWithObject: true })
  const thumbPipeline = sharp(bytes, { failOn: 'none' }).rotate().resize({ width: 640, withoutEnlargement: true })
  const thumb = await thumbPipeline.webp({ quality: 70 }).toBuffer()

  return {
    bytes: out.data,
    mimeType: 'image/webp',
    width: out.info.width,
    height: out.info.height,
    thumbnail: thumb,
  }
}
