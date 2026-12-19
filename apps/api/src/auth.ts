import { drizzleAdapter } from '@better-auth/drizzle-adapter'
import { passkey } from '@better-auth/passkey'
import { APIError, createAuthMiddleware } from 'better-auth/api'
import { betterAuth } from 'better-auth/minimal'
import { eq } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/d1'

import { apiOrigin } from './api-origin'
import { hostOnlyCookies } from './auth-cookies'
import * as schema from './db/auth-schema'

export interface AuthBindings {
  AUTH_RATE_LIMITER: RateLimit
  AUTH_ALLOWED_EMAIL: string
  AUTH_SIGN_UP_ENABLED?: string
  API_ORIGIN?: string
  BETTER_AUTH_SECRET: string
  CLOUDFLARE_ACCOUNT_ID?: string
  CLOUDFLARE_API_TOKEN?: string
  CLOUDFLARE_D1_DATABASE_ID?: string
  DB: D1Database
  /** Which deploy is answering (see wrangler.jsonc). */
  CF_VERSION_METADATA?: { id: string }
  ENVIRONMENT?: string
  PASSKEY_RP_ID?: string
  WEB_ORIGIN?: string
  GOOGLE_BOOKS_API_KEY?: string
}

/** The operator: the one account allowed to sign up without an invite. */
export function isOwner(env: AuthBindings, user: { email: string }) {
  return user.email.toLowerCase() === env.AUTH_ALLOWED_EMAIL.toLowerCase()
}

export interface AuthOptions {
  /**
   * Set only by the invite endpoint (invites.ts) after it checked and
   * claimed an invite: lets exactly this e-mail address sign up.
   */
  invitedEmail?: string
}

export function createAuth(env: AuthBindings, options: AuthOptions = {}) {
  const production = env.ENVIRONMENT === 'production'
  const deployed = production || env.ENVIRONMENT === 'staging'
  const webOrigin =
    env.WEB_ORIGIN ??
    (production ? 'https://home.shizuku86.com' : 'http://localhost:3000')

  const db = drizzle(env.DB, { schema })

  return betterAuth({
    baseURL: apiOrigin(env),
    database: drizzleAdapter(db, {
      provider: 'sqlite',
      schema,
    }),
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            const invited =
              options.invitedEmail !== undefined &&
              user.email.toLowerCase() === options.invitedEmail.toLowerCase()
            if (!invited && !isOwner(env, user)) {
              throw new APIError('FORBIDDEN', {
                message: 'This service does not accept public registration.',
              })
            }

            return { data: user }
          },
        },
      },
    },
    emailAndPassword: {
      disableSignUp:
        options.invitedEmail === undefined &&
        env.AUTH_SIGN_UP_ENABLED !== 'true',
      enabled: true,
      minPasswordLength: 12,
      revokeSessionsOnPasswordReset: true,
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== '/sign-in/email') return
        const email = ctx.body?.email
        if (typeof email !== 'string') return

        const existingUser = await db
          .select({ id: schema.user.id })
          .from(schema.user)
          .where(eq(schema.user.email, email.toLowerCase()))
          .limit(1)
        const userId = existingUser[0]?.id
        if (!userId) return

        const registeredPasskey = await db
          .select({ id: schema.passkey.id })
          .from(schema.passkey)
          .where(eq(schema.passkey.userId, userId))
          .limit(1)
        if (registeredPasskey.length > 0) {
          throw new APIError('FORBIDDEN', { message: 'PASSKEY_REQUIRED' })
        }
      }),
    },
    plugins: [
      passkey({
        origin: webOrigin,
        rpID: env.PASSKEY_RP_ID ?? (production ? 'shizuku86.com' : 'localhost'),
        rpName: 'shizuku86 home',
      }),
    ],
    rateLimit: {
      enabled: production,
      max: 100,
      window: 60,
      customRules: {
        '/sign-in/email': { max: 5, window: 60 },
        '/sign-up/email': { max: 3, window: 60 },
        '/sign-in/passkey': { max: 10, window: 60 },
        // Also how the keys confirm the login password (2.5).
        '/change-password': { max: 5, window: 60 },
      },
    },
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins: [webOrigin],
    // Deployed, the pages and the API share the web app's origin
    // (apps/web/src/worker.ts), and the cookies stay with that host.
    advanced: deployed ? hostOnlyCookies : undefined,
  })
}
