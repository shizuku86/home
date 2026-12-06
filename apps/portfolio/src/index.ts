import { accountPage, messagePage } from './page'
import type { PublicAccount } from './page'

interface Env {
  API: Fetcher
}

const api = 'https://api.shizuku86.com/api/v1/public'
const handlePattern = /^[a-z0-9_]{3,20}$/

function nonce() {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return btoa(String.fromCharCode(...bytes))
}

/** The same on every answer: no script, nothing indexed or kept. */
const common = {
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'X-Robots-Tag': 'noindex, nofollow',
}

function html(body: (nonce: string) => string, status = 200) {
  const n = nonce()
  return new Response(body(n), {
    status,
    headers: {
      ...common,
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': `default-src 'none'; img-src 'self' https:; style-src 'nonce-${n}'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
    },
  })
}

const notFound = () =>
  html(
    (n) =>
      messagePage(
        '見つかりません',
        'このページはありません。公開をやめたか、IDが変わったのかもしれません。',
        n,
      ),
    404,
  )

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method !== 'GET' && request.method !== 'HEAD')
      return new Response('Method Not Allowed', {
        status: 405,
        headers: { ...common, Allow: 'GET, HEAD' },
      })
    const { pathname } = new URL(request.url)
    if (pathname === '/robots.txt')
      return new Response('User-agent: *\nDisallow: /\n', {
        headers: { ...common, 'Content-Type': 'text/plain; charset=utf-8' },
      })
    if (pathname === '/')
      return html((n) =>
        messagePage(
          'portfolio.shizuku86.com',
          '公開しているアカウントのページは /@ID で開けます。',
          n,
        ),
      )
    const match = /^\/@([^/]+)(\/icon)?$/.exec(pathname)
    const handle = match?.[1]
    if (!handle || !handlePattern.test(handle)) return notFound()

    if (match[2]) {
      const icon = await env.API.fetch(`${api}/${handle}/icon`)
      const type = icon.headers.get('Content-Type') ?? ''
      if (!icon.ok || !/^image\/(jpeg|png|webp)$/.test(type))
        return new Response('Not Found', { status: 404, headers: common })
      return new Response(icon.body, {
        headers: {
          ...common,
          'Content-Type': type,
          // Shown here only while the account is public.
          'Cache-Control': 'no-cache',
          'Content-Security-Policy': "default-src 'none'",
        },
      })
    }

    const response = await env.API.fetch(`${api}/${handle}`)
    if (response.status === 404) return notFound()
    if (!response.ok)
      return html(
        (n) =>
          messagePage(
            '読み込めませんでした',
            '少しあとで開き直してください。',
            n,
          ),
        502,
      )
    const account = await response.json<PublicAccount>()
    return html((n) => accountPage(account, n))
  },
}
