import { cspNonceHeader } from '../csp-nonce-header'

/** A fresh nonce for one response: 128 random bits, base64. */
export function createCspNonce() {
  return btoa(
    String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))),
  )
}

/**
 * The page policy. Scripts run only from this origin or, inline, with the
 * response's nonce (the router puts it on the scripts it writes), so an
 * injected `<script>` or event handler does not run: the keys live in this
 * page. WebAssembly is compiled by libsodium (packages/e2ee). Styles stay
 * inline-capable: React's `style` attributes need it, and a style cannot
 * run code. The only frame is YouTube's privacy-enhanced player, for the
 * videos of the morning routine (lib/routine/youtube.ts); it runs in its
 * own origin and cannot reach this page.
 */
export function contentSecurityPolicy(nonce?: string) {
  return [
    "default-src 'self'",
    `script-src 'self' 'wasm-unsafe-eval'${nonce ? ` 'nonce-${nonce}'` : ''}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    "connect-src 'self' https://api.shizuku86.com https://api-staging.shizuku86.com http://localhost:8787 ws://localhost:3000",
    'frame-src https://www.youtube-nocookie.com',
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ')
}

export interface SecureOptions {
  /** The nonce the page's scripts carry; none for files and redirects. */
  nonce?: string
  /**
   * Enforce the policy. Off only under the Vite dev server, whose inline
   * scripts carry no nonce: there the policy is only reported.
   */
  enforceCsp: boolean
}

export function secureResponse(
  request: Request,
  response: Response,
  options: SecureOptions,
): Response {
  const headers = new Headers(response.headers)
  headers.delete('Content-Security-Policy')
  headers.delete('Content-Security-Policy-Report-Only')
  headers.set(
    options.enforceCsp
      ? 'Content-Security-Policy'
      : 'Content-Security-Policy-Report-Only',
    contentSecurityPolicy(options.nonce),
  )
  headers.set('X-Frame-Options', 'DENY')
  headers.set('X-Content-Type-Options', 'nosniff')
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')
  headers.set(
    'Permissions-Policy',
    'camera=(self), microphone=(), geolocation=(), payment=(), usb=(), publickey-credentials-get=(self), publickey-credentials-create=(self)',
  )
  if (new URL(request.url).protocol === 'https:') {
    headers.set('Strict-Transport-Security', 'max-age=31536000')
  } else {
    headers.delete('Strict-Transport-Security')
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  })
}

export function httpsRedirect(request: Request): Response | undefined {
  const url = new URL(request.url)
  // Keep local HTTP development working. Never trust Host/X-Forwarded-* headers.
  if (
    url.protocol === 'http:' &&
    ['home.shizuku86.com', 'home-staging.shizuku86.com'].includes(url.hostname)
  ) {
    url.protocol = 'https:'
    url.port = ''
    return new Response(null, { status: 308, headers: { Location: url.href } })
  }
}

export const immutableAssetCache = 'public, max-age=31536000, immutable'

/** Vite's build output: `/assets/name-XXXXXXXX.ext`, the 8 characters a hash. */
const hashedAsset = /^\/assets\/[^/]+-[A-Za-z0-9_-]{8}\.[A-Za-z0-9]+$/

export interface WebEnvironment {
  ASSETS: { fetch: (request: Request) => Promise<Response> }
}

export function createWebHandler(
  render: (request: Request) => Response | Promise<Response>,
  { enforceCsp }: { enforceCsp: boolean },
) {
  return async (request: Request, env: WebEnvironment): Promise<Response> => {
    const redirect = httpsRedirect(request)
    if (redirect) return secureResponse(request, redirect, { enforceCsp })

    // ASSETS returns 404 for non-assets; preserve Start's routing and error pages.
    const asset = ['GET', 'HEAD'].includes(request.method)
      ? await env.ASSETS.fetch(request)
      : undefined
    const fromAssets = !!asset && asset.status !== 404
    let nonce: string | undefined
    let response: Response
    if (fromAssets) response = asset
    else {
      // The page's nonce reaches the router in a header only this Worker
      // sets: one sent by the browser is replaced.
      nonce = createCspNonce()
      const headers = new Headers(request.headers)
      headers.set(cspNonceHeader, nonce)
      response = await render(new Request(request, { headers }))
    }
    const secured = secureResponse(request, response, { nonce, enforceCsp })
    // Built files carry a hash of their contents in the name, so a name
    // never changes meaning: browsers keep them for good instead of asking
    // again on every page load.
    if (
      fromAssets &&
      response.status === 200 &&
      hashedAsset.test(new URL(request.url).pathname)
    )
      secured.headers.set('Cache-Control', immutableAssetCache)
    return secured
  }
}
