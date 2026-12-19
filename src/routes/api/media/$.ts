import { createFileRoute } from '@tanstack/react-router'
import { readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { localUploadDir } from '#/lib/storage/storage.server'

const MIME_BY_EXT: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.mp4': 'video/mp4',
}

export const Route = createFileRoute('/api/media/$')({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const rawPath = params._splat || ''
        if (!rawPath || rawPath.includes('..') || rawPath.includes('\0')) {
          return new Response('Invalid path', { status: 400 })
        }

        const baseDir = path.resolve(localUploadDir())
        const target = path.resolve(baseDir, rawPath)
        if (!target.startsWith(baseDir + path.sep)) {
          return new Response('Forbidden', { status: 403 })
        }

        try {
          const info = await stat(target)
          if (!info.isFile()) return new Response('Not found', { status: 404 })
          const buf = await readFile(target)
          const ext = path.extname(target).toLowerCase()
          const contentType = MIME_BY_EXT[ext] || 'application/octet-stream'
          return new Response(buf, {
            status: 200,
            headers: {
              'Content-Type': contentType,
              'Content-Length': String(buf.length),
              'Cache-Control': 'public, max-age=31536000, immutable',
            },
          })
        } catch {
          return new Response('Not found', { status: 404 })
        }
      },
    },
  },
})
