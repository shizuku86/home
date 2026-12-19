import { renderPage } from './page'
import type { Outcome, Usage } from './page'

interface Env {
  API: Fetcher
  HOME_ORIGIN: string
}

/** Asks the API as the visitor (their sign-in cookie), inside Cloudflare. */
export async function readUsage(api: Fetcher, cookie: string | null) {
  if (!cookie) return { kind: 'signed-out' } satisfies Outcome
  const response = await api.fetch(
    'https://api.shizuku86.com/api/v1/cloudflare/usage',
    { headers: { Cookie: cookie } },
  )
  if (response.status === 401) return { kind: 'signed-out' } satisfies Outcome
  if (response.status === 403) return { kind: 'forbidden' } satisfies Outcome
  if (!response.ok)
    return {
      kind: 'failed',
      notConfigured: response.status === 503,
    } satisfies Outcome
  return {
    kind: 'usage',
    usage: await response.json<Usage>(),
  } satisfies Outcome
}

function nonce() {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return btoa(String.fromCharCode(...bytes))
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)
    if (request.method !== 'GET' && request.method !== 'HEAD')
      return new Response('Method Not Allowed', {
        status: 405,
        headers: { Allow: 'GET, HEAD' },
      })
    // The page is home.shizuku86.com/admin, which the web app hands here:
    // the session cookie is kept by that host alone. The old address
    // points there.
    if (url.pathname === '/')
      return new Response(null, {
        status: 308,
        headers: { Location: `${env.HOME_ORIGIN}/admin` },
      })
    if (url.pathname !== '/admin')
      return new Response('Not Found', { status: 404 })
    const outcome = await readUsage(env.API, request.headers.get('Cookie'))
    const n = nonce()
    return new Response(renderPage(outcome, env.HOME_ORIGIN, n), {
      status: outcome.kind === 'forbidden' ? 403 : 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Content-Security-Policy': `default-src 'none'; style-src 'nonce-${n}'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
        'Referrer-Policy': 'no-referrer',
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'DENY',
        'X-Robots-Tag': 'noindex, nofollow',
      },
    })
  },
}
