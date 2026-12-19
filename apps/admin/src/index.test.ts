import { describe, expect, it } from 'vitest'

import worker, { readUsage } from './index'
import { escapeHtml } from './page'

function api(status: number, json: unknown = {}) {
  const seen: { url: string; cookie: string | null }[] = []
  const fetcher = {
    fetch: async (url: string, init?: RequestInit) => {
      seen.push({
        url,
        cookie: new Headers(init?.headers).get('Cookie'),
      })
      return Response.json(json, { status })
    },
  } as unknown as Fetcher
  return { fetcher, seen }
}

const usage = {
  generatedAt: '2026-12-06T00:00:00Z',
  resetAt: '2026-12-07T00:00:00Z',
  metrics: [
    {
      id: 'workers-requests',
      label: 'Workers <リクエスト>',
      limit: 100000,
      used: 25000,
      remaining: 75000,
    },
  ],
}

function open(
  fetcher: Fetcher,
  init: RequestInit = {},
  url = 'https://home.shizuku86.com/admin',
) {
  return worker.fetch(new Request(url, init), {
    API: fetcher,
    HOME_ORIGIN: 'https://home.shizuku86.com',
  })
}

describe('the admin site', () => {
  it('asks the API as the visitor, and shows the usage', async () => {
    const { fetcher, seen } = api(200, usage)
    const response = await open(fetcher, {
      headers: { Cookie: 'session=abc' },
    })
    expect(seen).toEqual([
      {
        url: 'https://api.shizuku86.com/api/v1/cloudflare/usage',
        cookie: 'session=abc',
      },
    ])
    expect(response.status).toBe(200)
    const html = await response.text()
    expect(html).toContain('Workers &lt;リクエスト&gt;')
    expect(html).toContain('25%')
    expect(response.headers.get('Cache-Control')).toBe('no-store')
    expect(response.headers.get('X-Robots-Tag')).toContain('noindex')
    const csp = response.headers.get('Content-Security-Policy') ?? ''
    expect(csp).toContain("default-src 'none'")
    expect(csp).not.toContain('script-src')
    // The style's nonce is the one the policy names.
    const nonce = /'nonce-([^']+)'/.exec(csp)?.[1]
    expect(html).toContain(`<style nonce="${nonce}">`)
  })

  it('asks a signed-out visitor to sign in, without calling the API', async () => {
    const { fetcher, seen } = api(200, usage)
    const html = await (await open(fetcher)).text()
    expect(seen).toEqual([])
    expect(html).toContain('https://home.shizuku86.com/login')
  })

  it('shows nothing to anyone but the operator', async () => {
    const response = await open(api(403).fetcher, {
      headers: { Cookie: 'session=abc' },
    })
    expect(response.status).toBe(403)
    expect(await response.text()).toContain('管理者だけ')
    expect(await readUsage(api(401).fetcher, 'session=expired')).toEqual({
      kind: 'signed-out',
    })
    expect(await readUsage(api(503).fetcher, 'session=abc')).toEqual({
      kind: 'failed',
      notConfigured: true,
    })
  })

  it('serves only its page', async () => {
    const { fetcher } = api(200, usage)
    expect(
      (await open(fetcher, {}, 'https://home.shizuku86.com/admin/other'))
        .status,
    ).toBe(404)
    expect((await open(fetcher, { method: 'POST' })).status).toBe(405)
  })

  it('points its old address at the page on home', async () => {
    const { fetcher, seen } = api(200, usage)
    const response = await open(
      fetcher,
      { headers: { Cookie: 'session=abc' } },
      'https://admin.shizuku86.com/',
    )
    expect(response.status).toBe(308)
    expect(response.headers.get('Location')).toBe(
      'https://home.shizuku86.com/admin',
    )
    expect(seen).toEqual([])
  })

  it('escapes text', () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe(
      '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;',
    )
  })
})
