import { describe, expect, it } from 'vitest'

import { createAuth } from './auth'
import { hostOnlyCookies } from './auth-cookies'
import type { AuthBindings } from './auth'

// No credentials or database operations: inspect the real library's public configuration.
function options(environment: string, signUp = 'false') {
  return createAuth({
    DB: {} as D1Database,
    ENVIRONMENT: environment,
    AUTH_SIGN_UP_ENABLED: signUp,
    AUTH_ALLOWED_EMAIL: 'owner@example.test',
    BETTER_AUTH_SECRET: 'test-only-secret-never-used-for-a-real-session',
  } as AuthBindings).options
}

describe('authentication compatibility', () => {
  it('retains production origins, cookie scope and password policy', () => {
    const auth = options('production')
    expect(auth.baseURL).toBe('https://home.shizuku86.com')
    expect(auth.trustedOrigins).toEqual(['https://home.shizuku86.com'])
    expect(auth.advanced).toEqual(hostOnlyCookies)
    expect(auth.emailAndPassword).toMatchObject({
      enabled: true,
      disableSignUp: true,
      minPasswordLength: 12,
      revokeSessionsOnPasswordReset: true,
    })
    expect(auth.plugins.map((plugin) => plugin.id)).toEqual(['passkey'])
    expect(Object.hasOwn(auth, 'socialProviders')).toBe(false)
  })

  it.each(['production', 'staging'])(
    'keeps the %s cookies for the web host alone',
    async (environment) => {
      const auth = createAuth({
        DB: {} as D1Database,
        ENVIRONMENT: environment,
        AUTH_ALLOWED_EMAIL: 'owner@example.test',
        BETTER_AUTH_SECRET: 'test-only-secret-never-used-for-a-real-session',
      } as AuthBindings)
      const { authCookies } = await auth.$context
      for (const cookie of [
        authCookies.sessionToken,
        authCookies.sessionData,
        authCookies.dontRememberToken,
      ]) {
        expect(cookie.name).toMatch(/^__Host-better-auth\./)
        expect(cookie.attributes).toMatchObject({ secure: true, path: '/' })
        expect(cookie.attributes.domain).toBeUndefined()
      }
    },
  )

  it('keeps local origins and explicit signup opt-in', () => {
    const auth = options('development', 'true')
    expect(auth.baseURL).toBe('http://localhost:8787')
    expect(auth.trustedOrigins).toEqual(['http://localhost:3000'])
    expect(auth.advanced).toBeUndefined()
    expect(auth.emailAndPassword.disableSignUp).toBe(false)
  })
})
