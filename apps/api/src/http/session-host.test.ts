import { describe, expect, it } from 'vitest'

import app from '../index'
import type { ApiBindings } from '../bindings'
import { makesSessionsHere } from './session-host'

const production = {
  ENVIRONMENT: 'production',
  API_ORIGIN: 'https://home.shizuku86.com',
}

describe('where sessions are made', () => {
  it('deployed, only on the web app origin', () => {
    expect(
      makesSessionsHere(production, 'https://home.shizuku86.com/api/auth/x'),
    ).toBe(true)
    expect(
      makesSessionsHere(production, 'https://api.shizuku86.com/api/auth/x'),
    ).toBe(false)
    const staging = {
      ENVIRONMENT: 'staging',
      API_ORIGIN: 'https://home-staging.shizuku86.com',
    }
    expect(
      makesSessionsHere(
        staging,
        'https://home-staging.shizuku86.com/api/auth/x',
      ),
    ).toBe(true)
    expect(
      makesSessionsHere(
        staging,
        'https://api-staging.shizuku86.com/api/auth/x',
      ),
    ).toBe(false)
  })

  it('anywhere in local development and tests', () => {
    expect(
      makesSessionsHere(
        { ENVIRONMENT: 'development' },
        'http://localhost:8787/api/auth/x',
      ),
    ).toBe(true)
    expect(makesSessionsHere(undefined, 'http://localhost/api/auth/x')).toBe(
      true,
    )
  })

  it('refuses sign-in and invites on the API host', async () => {
    const env = production as unknown as ApiBindings
    const signIn = await app.request(
      'https://api.shizuku86.com/api/auth/sign-in/email',
      {
        method: 'POST',
        headers: {
          Origin: 'https://home.shizuku86.com',
          'Content-Type': 'application/json',
        },
        body: '{}',
      },
      env,
    )
    expect(signIn.status).toBe(403)
    const redeem = await app.request(
      'https://api.shizuku86.com/api/v1/invites/2222222222/redeem',
      {
        method: 'POST',
        headers: {
          Origin: 'https://home.shizuku86.com',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: 'Not here',
          email: 'not-here@example.invalid',
          password: 'a long enough password',
        }),
      },
      env,
    )
    expect(redeem.status).toBe(403)
  })
})
