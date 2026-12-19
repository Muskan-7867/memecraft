import { and, desc, eq } from 'drizzle-orm'
import { db } from '#/db/index'
import { generatedMemes } from '#/db/schema/generated-memes'
import { templates } from '#/db/schema/templates'
import { requireUser } from '#/lib/server/session.server'

export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue }
export type CanvasJson = { [key: string]: JsonValue }

export interface ProjectOut {
  id: string
  title: string
  imageUrl: string
  templateId: string | null
  templateSlug: string | null
  canvasJson: CanvasJson
  createdAt: string
  updatedAt: string | null
}

type ProjectRow = typeof generatedMemes.$inferSelect & { templateSlug?: string | null }

function toOut(r: ProjectRow): ProjectOut {
  return {
    id: r.id,
    title: r.title,
    imageUrl: r.imageUrl,
    templateId: r.templateId,
    templateSlug: r.templateSlug ?? null,
    canvasJson: (r.canvasJson ?? {}) as CanvasJson,
    createdAt: new Date(r.createdAt).toISOString(),
    updatedAt: r.updatedAt ? new Date(r.updatedAt).toISOString() : null,
  }
}

function projectSelect() {
  return db
    .select({
      id: generatedMemes.id,
      userId: generatedMemes.userId,
      title: generatedMemes.title,
      templateId: generatedMemes.templateId,
      imageUrl: generatedMemes.imageUrl,
      canvasJson: generatedMemes.canvasJson,
      createdAt: generatedMemes.createdAt,
      updatedAt: generatedMemes.updatedAt,
      templateSlug: templates.slug,
    })
    .from(generatedMemes)
    .leftJoin(templates, eq(generatedMemes.templateId, templates.id))
}

export async function saveProjectImpl(
  headers: Headers,
  input: { title: string; templateId?: string | null; imageUrl: string; canvasJson: CanvasJson },
): Promise<ProjectOut> {
  const user = await requireUser(headers)
  if (input.templateId) {
    const t = await db.query.templates.findFirst({
      where: eq(templates.id, input.templateId),
      columns: { id: true },
    })
    if (!t) throw new Error('TEMPLATE_NOT_FOUND')
  }
  const [created] = await db
    .insert(generatedMemes)
    .values({
      userId: user.id,
      title: input.title.trim().slice(0, 120) || 'Untitled meme',
      templateId: input.templateId ?? null,
      imageUrl: input.imageUrl,
      canvasJson: input.canvasJson,
    })
    .returning()
  const rows = await projectSelect().where(eq(generatedMemes.id, created!.id)).limit(1)
  return toOut(rows[0] as any)
}

export async function listProjectsImpl(headers: Headers): Promise<ProjectOut[]> {
  const user = await requireUser(headers)
  const rows = await projectSelect()
    .where(eq(generatedMemes.userId, user.id))
    .orderBy(desc(generatedMemes.updatedAt), desc(generatedMemes.createdAt))
    .limit(200)
  // List view doesn't need the (potentially large) canvas payload for every row
  return (rows as any[]).map((r) => ({ ...toOut(r), canvasJson: {} as CanvasJson }))
}

export async function getProjectImpl(headers: Headers, id: string): Promise<ProjectOut | null> {
  const user = await requireUser(headers)
  const rows = await projectSelect()
    .where(and(eq(generatedMemes.id, id), eq(generatedMemes.userId, user.id)))
    .limit(1)
  const row = rows[0] as any
  return row ? toOut(row) : null
}

export async function deleteProjectImpl(headers: Headers, id: string): Promise<{ ok: boolean }> {
  const user = await requireUser(headers)
  await db
    .delete(generatedMemes)
    .where(and(eq(generatedMemes.id, id), eq(generatedMemes.userId, user.id)))
  return { ok: true }
}
