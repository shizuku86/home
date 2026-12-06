import { describe, expect, it } from 'vitest'

import worker from './index'
import type { PublicAccount } from './page'

const account: PublicAccount = {
  handle: 'shizuku',
  name: 'しずく<script>',
  bio: '本が好き\n<b>です</b>',
  iconVersion: 2,
  books: [
    {
      title: '本の<題名>',
      subtitle: null,
      authors: ['著者A', '著者B'],
      seriesName: null,
      volumeNumber: null,
      publisher: null,
      coverImageUrl: 'https://example.test/c.jpg?a=1&b="2"',
      tags: [],
      readingStatus: 'finished',
      rating: 4.5,
      genres: ['novel'],
    },
  ],
}

function api(routes: Record<string, () => Response>) {
  const seen: string[] = []
  const fetcher = {
    fetch: async (url: string) => {
      seen.push(url)
      return (routes[url] ?? (() => new Response('', { status: 404 })))()
    },
  } as unknown as Fetcher
  return { fetcher, seen }
}

const open = (fetcher: Fetcher, path: string, method = 'GET') =>
  worker.fetch(
    new Request(`https://portfolio.shizuku86.com${path}`, { method }),
    { API: fetcher },
  )

const base = 'https://api.shizuku86.com/api/v1/public'

describe('the portfolio site', () => {
  it('shows a public account’s profile and books, escaped, with no script', async () => {
    const { fetcher, seen } = api({
      [`${base}/shizuku`]: () => Response.json(account),
    })
    const response = await open(fetcher, '/@shizuku')
    expect(seen).toEqual([`${base}/shizuku`])
    expect(response.status).toBe(200)
    const html = await response.text()
    expect(html).toContain('しずく&lt;script&gt;')
    expect(html).not.toContain('<script')
    expect(html).toContain('本が好き\n&lt;b&gt;です&lt;/b&gt;')
    expect(html).toContain('本の&lt;題名&gt;')
    expect(html).toContain('著者A、著者B')
    expect(html).toContain('読了 ・ ★4.5 ・ 小説')
    expect(html).toContain(
      'src="https://example.test/c.jpg?a=1&amp;b=&quot;2&quot;"',
    )
    expect(html).toContain('src="/@shizuku/icon?v=2"')
    expect(html).toContain('本棚（1冊）')
    const headers = response.headers
    expect(headers.get('X-Robots-Tag')).toBe('noindex, nofollow')
    expect(headers.get('Cache-Control')).toBe('no-store')
    expect(headers.get('Referrer-Policy')).toBe('no-referrer')
    const csp = headers.get('Content-Security-Policy') ?? ''
    expect(csp).toContain("default-src 'none'")
    expect(csp).not.toContain('script-src')
    const nonce = /'nonce-([^']+)'/.exec(csp)?.[1]
    expect(html).toContain(`<style nonce="${nonce}">`)
  })

  it('says not found for an account that is not public, or a bad ID', async () => {
    const { fetcher, seen } = api({})
    expect((await open(fetcher, '/@hidden')).status).toBe(404)
    for (const path of ['/@A', '/@a', '/@../x', '/@x/y', '/other'])
      expect((await open(fetcher, path)).status).toBe(404)
    // A bad ID never reaches the API.
    expect(seen).toEqual([`${base}/hidden`])
  })

  it('serves a public account’s icon, images only', async () => {
    const png = new Uint8Array([1, 2, 3])
    const { fetcher } = api({
      [`${base}/shizuku/icon`]: () =>
        new Response(png, { headers: { 'Content-Type': 'image/png' } }),
      [`${base}/other_1/icon`]: () =>
        new Response('<svg/>', {
          headers: { 'Content-Type': 'image/svg+xml' },
        }),
    })
    const icon = await open(fetcher, '/@shizuku/icon')
    expect(icon.status).toBe(200)
    expect(icon.headers.get('Content-Type')).toBe('image/png')
    // Not kept: gone the moment the account stops being public.
    expect(icon.headers.get('Cache-Control')).toBe('no-store')
    expect(new Uint8Array(await icon.arrayBuffer())).toEqual(png)
    expect((await open(fetcher, '/@other_1/icon')).status).toBe(404)
    expect((await open(fetcher, '/@nobody/icon')).status).toBe(404)
  })

  it('keeps robots out, and serves only reading', async () => {
    const { fetcher } = api({})
    expect(await (await open(fetcher, '/robots.txt')).text()).toContain(
      'Disallow: /',
    )
    expect((await open(fetcher, '/')).status).toBe(200)
    expect((await open(fetcher, '/@shizuku', 'POST')).status).toBe(405)
  })

  it('says so when the API fails', async () => {
    const { fetcher } = api({
      [`${base}/shizuku`]: () => new Response('', { status: 500 }),
    })
    expect((await open(fetcher, '/@shizuku')).status).toBe(502)
  })
})
