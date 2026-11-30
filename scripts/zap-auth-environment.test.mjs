import { describe, expect, it } from 'vitest'
import { zapAuthEnvironment } from './zap-auth-environment.mjs'

describe('ZAP session environment', () => {
  it('writes separate GitHub environment entries, preserving cookie values', () => {
    const authHeaderSiteKey = ['ZAP_AUTH_HEADER', 'SITE'].join('_')
    const entries = zapAuthEnvironment('session=test=value; other=fixture')
      .trimEnd()
      .split('\n')
      .map((line) => {
        const equals = line.indexOf('=')
        return [line.slice(0, equals), line.slice(equals + 1)]
      })
    expect(Object.fromEntries(entries)).toEqual({
      ZAP_AUTH_HEADER: 'Cookie',
      ZAP_AUTH_HEADER_VALUE: 'session=test=value; other=fixture',
      [authHeaderSiteKey]: 'shizuku86.com',
    })
  })

  it.each(['', 'cookie\nINJECTED=value', 'cookie\rINJECTED=value'])(
    'rejects missing cookies and environment entry injection',
    (cookies) => {
      expect(() => zapAuthEnvironment(cookies)).toThrow(/single-line/)
    },
  )
})
