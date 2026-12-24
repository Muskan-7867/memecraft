import { MongoClient, type Db } from 'mongodb'
import {
  categoriesCollection,
  mediaCollection,
  postsCollection,
  templatesCollection,
  templateViewsCollection,
  viewEventsCollection,
} from './models'

/**
 * MongoDB client (official driver). Singleton cached on globalThis so dev
 * HMR and serverless invocations reuse one client instead of opening a new
 * connection pool per import. Point MONGODB_URI at local Docker MongoDB or
 * a hosted cluster (MongoDB Atlas on Vercel).
 *
 * Nothing connects at import time: getDb() is lazy, so the app can still
 * boot (and fall back to live Imgflip data) before MONGODB_URI is set.
 */
declare global {
  // eslint-disable-next-line no-var
  var __memecraftMongoClient: MongoClient | undefined
  // eslint-disable-next-line no-var
  var __memecraftMongoPromise: Promise<MongoClient> | undefined
  // eslint-disable-next-line no-var
  var __memecraftMongoIndexes: Promise<void> | undefined
}

function dbNameFromUri(uri: string): string | undefined {
  try {
    const name = new URL(uri).pathname.replace(/^\//, '')
    return name || undefined
  } catch {
    return undefined
  }
}

export async function getClient(): Promise<MongoClient> {
  if (globalThis.__memecraftMongoClient) return globalThis.__memecraftMongoClient
  if (!globalThis.__memecraftMongoPromise) {
    const uri = process.env.MONGODB_URI
    if (!uri) {
      throw new Error('MONGODB_URI is not set (see .env.example)')
    }
    const client = new MongoClient(uri, {
      // Small pool: Vercel spawns many concurrent function instances.
      maxPoolSize: 10,
      minPoolSize: 0,
      // Fail fast so callers can fall back instead of hanging on a dead DB.
      serverSelectionTimeoutMS: 5000,
    })
    globalThis.__memecraftMongoPromise = client.connect().catch((err) => {
      globalThis.__memecraftMongoPromise = undefined
      throw err
    })
  }
  globalThis.__memecraftMongoClient = await globalThis.__memecraftMongoPromise
  return globalThis.__memecraftMongoClient
}

export async function getDb(): Promise<Db> {
  const client = await getClient()
  const uri = process.env.MONGODB_URI as string
  const dbName = process.env.MONGODB_DB || dbNameFromUri(uri) || 'memecraft'
  return client.db(dbName)
}

export async function closeDb(): Promise<void> {
  const client = globalThis.__memecraftMongoClient
  globalThis.__memecraftMongoClient = undefined
  globalThis.__memecraftMongoPromise = undefined
  globalThis.__memecraftMongoIndexes = undefined
  if (client) await client.close()
}

/**
 * Create the indexes that back the old Postgres unique/index constraints.
 * Idempotent; safe to call on every boot (memoized per process).
 */
export function ensureIndexes(db: Db): Promise<void> {
  if (!globalThis.__memecraftMongoIndexes) {
    globalThis.__memecraftMongoIndexes = (async () => {
      await Promise.all([
        categoriesCollection(db).createIndex({ slug: 1 }, { unique: true }),
        categoriesCollection(db).createIndex({ sortOrder: 1 }),
        templatesCollection(db).createIndex({ slug: 1 }, { unique: true }),
        // Mirrors the Postgres unique(source, sourceTemplateId), where rows
        // with a NULL source_template_id never conflict.
        templatesCollection(db).createIndex(
          { source: 1, sourceTemplateId: 1 },
          {
            unique: true,
            partialFilterExpression: { sourceTemplateId: { $type: 'string' } },
          },
        ),
        templatesCollection(db).createIndex({ categoryId: 1 }),
        templatesCollection(db).createIndex({ isActive: 1, isFeatured: 1 }),
        templatesCollection(db).createIndex({ usageCount: -1 }),
        templatesCollection(db).createIndex({ isActive: 1, createdAt: -1 }),
        templatesCollection(db).createIndex({ name: 1 }),
        templateViewsCollection(db).createIndex({ templateId: 1, createdAt: -1 }),
        postsCollection(db).createIndex({ status: 1, publishedAt: -1 }),
        postsCollection(db).createIndex({ status: 1, createdAt: -1 }),
        postsCollection(db).createIndex({ deletedAt: 1 }),
        mediaCollection(db).createIndex({ postId: 1 }, { unique: true }),
        mediaCollection(db).createIndex({ hash: 1 }, { unique: true, sparse: true }),
        viewEventsCollection(db).createIndex({ postId: 1, createdAt: -1 }),
        viewEventsCollection(db).createIndex({ viewerKey: 1, postId: 1, createdAt: -1 }),
      ])
    })().catch((err) => {
      globalThis.__memecraftMongoIndexes = undefined
      throw err
    })
  }
  return globalThis.__memecraftMongoIndexes
}
