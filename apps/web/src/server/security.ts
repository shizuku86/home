// Report-only until staging browser checks confirm the SSR and resource policy.
export const reportOnlyCsp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https:",
  "font-src 'self' data:",
  "connect-src 'self' https://api.shizuku86.com https://api-staging.shizuku86.com http://localhost:8787 ws://localhost:3000",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ')

export function secureResponse(request: Request, response: Response): Response {
  const headers = new Headers(response.headers)
  headers.set('Content-Security-Policy-Report-Only', reportOnlyCsp)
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
) {
  return async (request: Request, env: WebEnvironment): Promise<Response> => {
    const redirect = httpsRedirect(request)
    if (redirect) return secureResponse(request, redirect)

    // ASSETS returns 404 for non-assets; preserve Start's routing and error pages.
    const asset = ['GET', 'HEAD'].includes(request.method)
      ? await env.ASSETS.fetch(request)
      : undefined
    const fromAssets = !!asset && asset.status !== 404
    const response = fromAssets ? asset : await render(request)
    const secured = secureResponse(request, response)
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
