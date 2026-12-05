import { describe, expect, it } from 'vitest'

import { trustedOrigins } from './origins'

describe('trustedOrigins', () => {
  it('trusts only the web app in production and staging', () => {
    expect(
      trustedOrigins({
        ENVIRONMENT: 'production',
        WEB_ORIGIN: 'https://home.shizuku86.com',
      }),
    ).toEqual(['https://home.shizuku86.com'])
    expect(
      trustedOrigins({
        ENVIRONMENT: 'staging',
        WEB_ORIGIN: 'https://home-staging.shizuku86.com',
      }),
    ).toEqual(['https://home-staging.shizuku86.com'])
    expect(trustedOrigins({ ENVIRONMENT: 'production' })).toEqual([
      'https://home.shizuku86.com',
    ])
  })

  it('also trusts the local web app in development', () => {
    expect(trustedOrigins({ ENVIRONMENT: 'development' })).toEqual([
      'http://localhost:3000',
      'https://home.shizuku86.com',
    ])
    expect(
      trustedOrigins({
        ENVIRONMENT: 'development',
        WEB_ORIGIN: 'http://localhost:3000',
      }),
    ).toEqual(['http://localhost:3000'])
  })
})
