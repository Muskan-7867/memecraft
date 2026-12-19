import { createFileRoute } from '@tanstack/react-router'
import { randomBytes } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { db } from '#/db'
import { media } from '#/db/schema/media'
import { posts } from '#/db/schema/posts'
import { postCategories } from '#/db/schema/categories'
import { tags, postTags } from '#/db/schema/tags'
import { user as userTable } from '#/db/schema/auth'
import { requireUser, clientIp } from '#/lib/server/session.server'
import { detectMedia, LIMITS, processImage } from '#/lib/storage/media.server'
import { sha256Hex, storeObject } from '#/lib/storage/storage.server'
import { computeScores } from '#/lib/trending'
import { parseTags, uniqueSlug } from '#/lib/utils'
import { enqueue, QUEUE_NAMES } from '#/lib/queues/queue.server'

// Simple in-memory upload rate limiter (10 uploads per 10 minutes per user/IP)
const uploadBuckets = new Map<string, { count: number; resetAt: number }>()

function checkUploadRateLimit(key: string): boolean {
  const now = Date.now()
  const entry = uploadBuckets.get(key)
  if (!entry || entry.resetAt < now) {
    uploadBuckets.set(key, { count: 1, resetAt: now + 10 * 60_000 })
    return true
  }
  if (entry.count >= 10) return false
  entry.count += 1
  return true
}

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

export const Route = createFileRoute('/api/upload')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let user
        try {
          user = await requireUser(request.headers)
        } catch {
          return json({ ok: false, error: 'Please sign in to upload memes.' }, 401)
        }

        const ip = clientIp(request.headers)
        if (!checkUploadRateLimit(`${user.id}:${ip}`)) {
          return json(
            { ok: false, error: 'Upload rate limit reached. Please wait a few minutes.' },
            429,
          )
        }

        try {
          const form = await request.formData()
          const file = form.get('file')
          const title = String(form.get('title') || '').trim()
          const description = String(form.get('description') || '').trim() || null
          const categoryIdsRaw = String(form.get('categoryIds') || '')
          const tagsRaw = String(form.get('tags') || '')

          if (!(file instanceof File)) {
            return json({ ok: false, error: 'No media file provided.' }, 400)
          }
          if (!['avatar', 'template', 'project'].includes(String(form.get('purpose') || '')) && (title.length < 3 || title.length > 160)) {
            return json({ ok: false, error: 'Title must be between 3 and 160 characters.' }, 400)
          }

          const rawBytes = Buffer.from(await file.arrayBuffer())
          const detected = detectMedia(rawBytes)
          if (!detected) {
            return json(
              { ok: false, error: 'Unsupported or invalid file signature. Use JPEG, PNG, WebP, GIF, or MP4.' },
              400,
            )
          }

          if (detected.kind === 'video' && rawBytes.length > LIMITS.videoBytes) {
            return json({ ok: false, error: 'Video exceeds 60 MB limit.' }, 400)
          }
          if (detected.kind === 'image' && rawBytes.length > LIMITS.imageBytes) {
            return json({ ok: false, error: 'Image exceeds 15 MB limit.' }, 400)
          }

          // Template / project image mode: process + store, return URL (no post created).
          // Templates: admins only. Projects: any signed-in user (rendered meme export).
          const purpose = String(form.get('purpose') || '')
          if (purpose === 'template' || purpose === 'project') {
            if (purpose === 'template' && user.role !== 'ADMIN') {
              return json({ ok: false, error: 'Only admins can upload templates.' }, 403)
            }
            if (detected.kind !== 'image') {
              return json({ ok: false, error: 'Expected an image file (JPEG, PNG, WebP, or GIF).' }, 400)
            }
            const processed = detected.isGif
              ? { bytes: rawBytes, mimeType: 'image/gif' }
              : await processImage(rawBytes, detected)
            const stored = await storeObject(processed.bytes, processed.mimeType, purpose === 'template' ? 'templates' : 'projects')
            return json({ ok: true, url: stored.url })
          }

          // Avatar mode: process + store, update the user's image, return URL
          if (String(form.get('purpose') || '') === 'avatar') {
            if (detected.kind !== 'image' || detected.isGif) {
              return json({ ok: false, error: 'Avatar must be a still image (JPEG, PNG, or WebP).' }, 400)
            }
            const processedAvatar = await processImage(rawBytes, detected)
            const avatarStored = await storeObject(processedAvatar.bytes, processedAvatar.mimeType, 'avatars')
            await db.update(userTable).set({ image: avatarStored.url }).where(eq(userTable.id, user.id))
            return json({ ok: true, url: avatarStored.url })
          }

          let finalBytes: Uint8Array = rawBytes
          let finalMime = detected.mimeType
          let width: number | null = null
          let height: number | null = null
          let thumbnailUrl: string | null = null

          if (detected.kind === 'image') {
            const processed = await processImage(rawBytes, detected)
            finalBytes = processed.bytes
            finalMime = processed.mimeType
            width = processed.width
            height = processed.height
            if (processed.thumbnail) {
              const thumbStored = await storeObject(processed.thumbnail, 'image/webp', 'thumbs')
              thumbnailUrl = thumbStored.url
            }
          }

          const stored = await storeObject(finalBytes, finalMime, 'posts')
          const hash = sha256Hex(finalBytes)

          // Duplicate detection: same processed bytes already on the platform
          const [dupe] = await db
            .select({ id: media.id })
            .from(media)
            .where(eq(media.hash, hash))
            .limit(1)
          if (dupe) {
            return json({ ok: false, error: 'This exact file has already been posted.' }, 409)
          }
          const mediaType = detected.kind === 'video' ? 'VIDEO' : detected.isGif ? 'GIF' : 'IMAGE'

          const requireModeration = process.env.REQUIRE_POST_MODERATION !== 'false'
          const status = requireModeration ? 'PENDING' : 'PUBLISHED'
          const now = new Date()
          const scores = computeScores(
            { upvotes: 0, downvotes: 0, commentCount: 0, shareCount: 0, qualifiedViews: 0 },
            status === 'PUBLISHED' ? now : null,
            now,
            now,
          )

          const slug = uniqueSlug(title, randomBytes(3).toString('hex'))
          const categoryIds = categoryIdsRaw
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
            .slice(0, 3)
          const tagNames = parseTags(tagsRaw)

          const created = await db.transaction(async (tx) => {
            const [postRow] = await tx
              .insert(posts)
              .values({
                slug,
                title,
                description,
                authorId: user.id,
                status,
                trendingScore: scores.trendingScore,
                hotScore: scores.hotScore,
                publishedAt: status === 'PUBLISHED' ? now : null,
              })
              .returning()

            await tx.insert(media).values({
              postId: postRow!.id,
              type: mediaType,
              url: stored.url,
              thumbnailUrl,
              mimeType: finalMime,
              fileSize: finalBytes.length,
              width,
              height,
              hash,
            })

            if (categoryIds.length > 0) {
              await tx
                .insert(postCategories)
                .values(categoryIds.map((categoryId) => ({ postId: postRow!.id, categoryId })))
                .onConflictDoNothing()
            }

            for (const name of tagNames) {
              const tagSlug = name.toLowerCase().replace(/[^a-z0-9-]+/g, '-')
              let [tagRow] = await tx.select().from(tags).where(eq(tags.slug, tagSlug)).limit(1)
              if (!tagRow) {
                ;[tagRow] = await tx
                  .insert(tags)
                  .values({ name, slug: tagSlug })
                  .onConflictDoNothing()
                  .returning()
                if (!tagRow) {
                  ;[tagRow] = await tx.select().from(tags).where(eq(tags.slug, tagSlug)).limit(1)
                }
              }
              if (tagRow) {
                await tx
                  .insert(postTags)
                  .values({ postId: postRow!.id, tagId: tagRow.id })
                  .onConflictDoNothing()
              }
            }

            return postRow!
          })

          await enqueue(QUEUE_NAMES.media, 'post-uploaded', {
            postId: created.id,
            mediaType,
          })

          return json({ ok: true, post: { slug: created.slug, status: created.status } }, 201)
        } catch (err) {
          console.error('[upload] error:', err)
          return json({ ok: false, error: 'Failed to process upload.' }, 500)
        }
      },
    },
  },
})
