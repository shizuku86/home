import { Hono } from 'hono'
import { describe, expect, it } from 'vitest'

import type { AuthBindings } from '../auth'
import {
  expireSharedCookies,
  expiredSharedCookie,
  sharedCookieNames,
} from './expire-shared-cookies'

function app() {
  const hono = new Hono<{ Bindings: AuthBindings }>()
  hono.use('*', expireSharedCookies)
  hono.get('/', (c) => {
    c.header('Set-Cookie', 'kept=1; Path=/')
    return c.text('ok')
  })
  return hono
}

const cookie =
  '__Secure-better-auth.session_token=a; __Host-better-auth.session_token=b; __Secure-better-auth.session_data=c; other=d'

function answer(environment: string, header = cookie) {
  return app().request(
    '/',
    { headers: { Cookie: header } },
    {
      ENVIRONMENT: environment,
    },
  )
}

describe('left-over shared cookies', () => {
  it('finds only the old shared names, once each', () => {
    expect(
      sharedCookieNames(`${cookie}; __Secure-better-auth.session_token=e`),
    ).toEqual([
      '__Secure-better-auth.session_token',
      '__Secure-better-auth.session_data',
    ])
    expect(sharedCookieNames(undefined)).toEqual([])
    expect(sharedCookieNames('__Host-better-auth.session_token=b')).toEqual([])
  })

  it('drops them on the whole domain in production, keeping other cookies', async () => {
    const response = await answer('production')
    expect(response.headers.getSetCookie()).toEqual([
      'kept=1; Path=/',
      expiredSharedCookie('__Secure-better-auth.session_token'),
      expiredSharedCookie('__Secure-better-auth.session_data'),
    ])
    expect(expiredSharedCookie('x')).toBe(
      'x=; Domain=shizuku86.com; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Lax',
    )
    expect(await response.text()).toBe('ok')
  })

  it('leaves answers alone elsewhere or without them', async () => {
    expect((await answer('staging')).headers.getSetCookie()).toEqual([
      'kept=1; Path=/',
    ])
    expect(
      (await answer('production', 'other=d')).headers.getSetCookie(),
    ).toEqual(['kept=1; Path=/'])
  })
})
