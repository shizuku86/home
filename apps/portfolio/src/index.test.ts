import { describe, expect, it } from 'vitest'

import worker from './index'
import type { PublicAccount } from '../../shared/public-account'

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
      isbn13: null,
      label: null,
      labelNumber: null,
      genres: ['novel'],
      language: 'ja',
      publishedDate: null,
      addedOn: null,
      magazine: null,
    },
  ],
  view: {},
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

  it('shows magazines apart from the books, issue by issue', async () => {
    const issue = (n: number) => ({
      ...account.books[0],
      title: `雑誌 2026年${n}月号`,
      seriesName: '雑誌',
      volumeNumber: `2026年${n}月号`,
      magazine: {
        code: '0123456',
        year: 2026,
        issue: n,
        week: null,
        extra: false,
      },
    })
    const { fetcher } = api({
      [`${base}/shizuku`]: () =>
        Response.json({
          ...account,
          books: [issue(12), ...account.books, issue(2)],
        }),
    })
    const html = await (await open(fetcher, '/@shizuku')).text()
    expect(html).toContain('本棚（1冊）')
    expect(html).toContain('雑誌（2冊）')
    const magazines = html.slice(html.indexOf('雑誌（2冊）'))
    expect(magazines).not.toContain('本の&lt;題名&gt;')
    expect(magazines.indexOf('2026年2月号')).toBeLessThan(
      magazines.indexOf('2026年12月号'),
    )
    // No section for magazines when there are none.
    const { fetcher: books } = api({
      [`${base}/shizuku`]: () => Response.json(account),
    })
    expect(await (await open(books, '/@shizuku')).text()).not.toContain(
      '雑誌（',
    )
  })

  it('orders and groups the books as the owner chose for others', async () => {
    const volume = (n: number, title = `シリーズ ${n}`) => ({
      ...account.books[0],
      title,
      seriesName: title.startsWith('シリーズ') ? 'シリーズ' : null,
      volumeNumber: title.startsWith('シリーズ') ? String(n) : null,
      rating: n,
    })
    const books = [volume(1), volume(3, 'あいう'), volume(2)]
    const page = async (view: PublicAccount['view']) => {
      const { fetcher } = api({
        [`${base}/shizuku`]: () => Response.json({ ...account, books, view }),
      })
      return (await open(fetcher, '/@shizuku')).text()
    }
    // Unchosen: every book on its own, by series and volume.
    const plain = await page({})
    expect(plain.indexOf('シリーズ 1')).toBeLessThan(
      plain.indexOf('シリーズ 2'),
    )
    expect(plain).not.toContain('2冊（1〜2巻）')
    // By score, each series once.
    const chosen = await page({
      books: { sort: 'rating', group: 'series', layout: 'table' },
    })
    expect(chosen).toContain('2冊（1〜2巻）')
    expect(chosen).toContain('★1.0〜2.0')
    expect(chosen).not.toContain('シリーズ 1')
    expect(chosen.indexOf('あいう')).toBeLessThan(
      chosen.indexOf('2冊（1〜2巻）'),
    )
    // Answers from before the view still show.
    const { fetcher } = api({
      [`${base}/shizuku`]: () =>
        Response.json({ ...account, books, view: undefined }),
    })
    expect((await open(fetcher, '/@shizuku')).status).toBe(200)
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
