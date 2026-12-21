import { describe, expect, it } from 'vitest'

import worker from './index'

describe('shizuku86.com', () => {
  it('answers the file that lets the iOS app use the passkeys', async () => {
    const response = worker.fetch(
      new Request(
        'https://shizuku86.com/.well-known/apple-app-site-association',
      ),
    )
    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toMatch(/^application\/json/)
    expect(await response.json()).toEqual({
      webcredentials: { apps: ['54V522KY3M.com.shizuku86.home'] },
    })
  })

  it('sends the misspelt domain to shizuku86.com', () => {
    const response = worker.fetch(new Request('https://www.sizuku86.com/a?b=1'))
    expect(response.status).toBe(308)
    expect(response.headers.get('location')).toBe('https://shizuku86.com/a?b=1')
  })

  it('sends everything else on shizuku86.com to the site', () => {
    const response = worker.fetch(
      new Request('https://shizuku86.com/library?view=shelf'),
    )
    expect(response.status).toBe(308)
    expect(response.headers.get('location')).toBe(
      'https://home.shizuku86.com/library?view=shelf',
    )
  })
})
