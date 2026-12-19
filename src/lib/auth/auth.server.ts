import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { db } from '#/db/index'
import * as schema from '#/db/schema/index'

/**
 * Better Auth server configuration (server-only), using the official
 * Drizzle adapter against the schema in src/db/schema/auth.ts.
 * - Email/password always enabled.
 * - Google OAuth only when GOOGLE_CLIENT_ID/SECRET are set.
 * - UUID ids (advanced.database.generateId = 'uuid').
 *
 * NOTE: `sendResetPassword` currently logs the reset link server-side.
 * Wire a real mailer (Resend/SES/SMTP) here before production use.
 */
const googleEnabled = Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET)

export const auth = betterAuth({
  appName: process.env.VITE_APP_NAME || 'MemeCraft',
  baseURL: process.env.BETTER_AUTH_URL || 'http://localhost:3000',
  secret: process.env.BETTER_AUTH_SECRET,
  database: drizzleAdapter(db, {
    provider: 'pg',
    schema: {
      user: schema.user,
      session: schema.session,
      account: schema.account,
      verification: schema.verification,
    },
    camelCase: true,
  }),
  advanced: {
    defaultCookiePrefix: 'memecraft',
    database: {
      generateId: 'uuid',
    },
  },
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: false,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    sendResetPassword: async ({ user, url }) => {
      // TODO(production): send email via your mail provider instead of logging.
      console.info(`[auth] Password reset requested for ${user.email}: ${url}`)
    },
    onPasswordReset: async ({ user }) => {
      console.info(`[auth] Password reset completed for ${user.email}`)
    },
  },
  ...(googleEnabled
    ? {
        socialProviders: {
          google: {
            clientId: process.env.GOOGLE_CLIENT_ID as string,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET as string,
          },
        },
      }
    : {}),
  user: {
    additionalFields: {
      // Required at sign-up through our UI; optional in the adapter so OAuth
      // sign-ups don't break — backfilled lazily (see session.server.ts).
      username: { type: 'string', required: false, unique: true, input: true },
      bio: { type: 'string', required: false, input: true },
      role: { type: 'string', required: false, defaultValue: 'USER', input: false },
      banned: { type: 'boolean', required: false, defaultValue: false, input: false },
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7, // 7 days
    updateAge: 60 * 60 * 24, // refresh daily
    cookieCache: { enabled: true, maxAge: 5 * 60 },
  },
})

export type Auth = typeof auth
export { db }
