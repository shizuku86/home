import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { cspNonceHeader } from '../csp-nonce-header'
import { createWebHandler, secureResponse } from './security'

const enforced = { enforceCsp: true }

const origins = ['home.shizuku86.com', 'home-staging.shizuku86.com']

describe.each(origins)('%s web delivery', (host) => {
  it.each([
    '/',
    '/login',
    '/library',
    '/missing',
    '/assets/app-B4P7DGt-.js',
    '/assets/app.js',
  ])('secures %s while preserving the response', async (path) => {
    const original = new Response('original', {
      status: path === '/missing' ? 404 : 200,
      headers: {
        'Content-Type': path.endsWith('.js') ? 'text/javascript' : 'text/html',
        'Set-Cookie': 'session=unchanged; Secure; HttpOnly',
        ETag: 'asset-version',
        'Cache-Control': 'public, max-age=3600',
      },
    })
    const render = vi.fn(async () => original)
    const assetFetch = vi.fn(async () =>
      path.startsWith('/assets/')
        ? original
        : new Response(null, { status: 404 }),
    )
    const response = await createWebHandler(render, enforced)(
      new Request(`https://${host}${path}`),
      { ASSETS: { fetch: assetFetch } },
    )
    expect(response.status).toBe(original.status)
    expect(await response.text()).toBe('original')
    for (const header of ['Content-Type', 'Set-Cookie', 'ETag']) {
      expect(response.headers.get(header)).toBe(original.headers.get(header))
    }
    // Hashed build files are kept for good; pages keep their own policy.
    expect(response.headers.get('Cache-Control')).toBe(
      path === '/assets/app-B4P7DGt-.js'
        ? 'public, max-age=31536000, immutable'
        : original.headers.get('Cache-Control'),
    )
    expect(render).toHaveBeenCalledTimes(path.startsWith('/assets/') ? 0 : 1)
    expect(response.headers.get('Strict-Transport-Security')).toBe(
      'max-age=31536000',
    )
    expect(response.headers.get('X-Frame-Options')).toBe('DENY')
    expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff')
    const csp = response.headers.get('Content-Security-Policy')
    expect(csp).toContain("frame-ancestors 'none'")
    // Only YouTube's privacy-enhanced player may be framed.
    expect(csp).toContain('frame-src https://www.youtube-nocookie.com;')
    expect(csp).not.toContain("'unsafe-inline' 'nonce")
    expect(csp).toMatch(/script-src 'self' 'wasm-unsafe-eval'(;| 'nonce-)/)
    expect(
      response.headers.get('Content-Security-Policy-Report-Only'),
    ).toBeNull()
    // Pages get a nonce of their own, handed to the router; files none.
    const page = !path.startsWith('/assets/')
    expect(/'nonce-[A-Za-z0-9+/]{22}=='/.test(csp ?? '')).toBe(page)
    expect(response.headers.get('Permissions-Policy')).toContain(
      'camera=(self)',
    )
    expect(response.headers.get('Permissions-Policy')).toContain(
      'publickey-credentials-get=(self)',
    )
  })

  it('redirects HTTP before rendering, preserving method with 308 and a same-host URL', async () => {
    const render = vi.fn()
    const fetch = vi.fn()
    const response = await createWebHandler(render, enforced)(
      new Request(`http://${host}//evil.example/login?next=%2Flibrary`, {
        method: 'POST',
        headers: { 'X-Forwarded-Proto': 'https', Host: 'evil.example' },
      }),
      { ASSETS: { fetch } },
    )
    expect(response.status).toBe(308)
    expect(response.headers.get('Location')).toBe(
      `https://${host}//evil.example/login?next=%2Flibrary`,
    )
    expect(response.headers.has('Strict-Transport-Security')).toBe(false)
    expect(render).not.toHaveBeenCalled()
    expect(fetch).not.toHaveBeenCalled()
  })
})

it('keeps local HTTP development available without HSTS', async () => {
  const response = await createWebHandler(
    async () => new Response('local'),
    enforced,
  )(new Request('http://localhost:3000/login'), {
    ASSETS: { fetch: async () => new Response(null, { status: 404 }) },
  })
  expect(response.status).toBe(200)
  expect(response.headers.has('Strict-Transport-Security')).toBe(false)
})

it('preserves redirects and bodyless responses', () => {
  for (const response of [
    Response.redirect('https://example.com', 302),
    new Response(null, { status: 304 }),
  ]) {
    const secured = secureResponse(
      new Request('https://home.shizuku86.com'),
      response,
      enforced,
    )
    expect(secured.status).toBe(response.status)
    expect(secured.headers.get('Location')).toBe(
      response.headers.get('Location'),
    )
    expect(secured.body).toBeNull()
  }
})

it.each(['wrangler.jsonc', 'wrangler.staging.jsonc'])(
  'routes all responses through the security worker in %s',
  (file) => {
    const config = readFileSync(
      new URL(`../../${file}`, import.meta.url),
      'utf8',
    )
    expect(config).toContain('"main": "src/worker.ts"')
    expect(config).toContain('"binding": "ASSETS"')
    expect(config).toContain('"run_worker_first": true')
  },
)

it('forwards POST bodies to Start without passing through the asset service', async () => {
  const assetFetch = vi.fn()
  const render = vi.fn(async (request: Request) => {
    expect(request.method).toBe('POST')
    expect(await request.text()).toBe('action-payload')
    return new Response('action-result')
  })
  const response = await createWebHandler(render, enforced)(
    new Request('https://home.shizuku86.com/action', {
      method: 'POST',
      body: 'action-payload',
    }),
    { ASSETS: { fetch: assetFetch } },
  )
  expect(await response.text()).toBe('action-result')
  expect(assetFetch).not.toHaveBeenCalled()
})

it('keeps the cache policy of an asset that is not a plain success', async () => {
  for (const status of [206, 304]) {
    const original = new Response(null, {
      status,
      headers: { 'Cache-Control': 'public, max-age=0, must-revalidate' },
    })
    const response = await createWebHandler(
      async () => new Response('page'),
      enforced,
    )(new Request('https://home.shizuku86.com/assets/app-B4P7DGt-.js'), {
      ASSETS: { fetch: async () => original },
    })
    expect(response.headers.get('Cache-Control')).toBe(
      'public, max-age=0, must-revalidate',
    )
  }
})

it('preserves HEAD asset responses', async () => {
  const assetFetch = vi.fn(async (request: Request) => {
    expect(request.method).toBe('HEAD')
    return new Response(null, {
      headers: { 'Content-Type': 'text/css', ETag: 'v1' },
    })
  })
  const response = await createWebHandler(vi.fn(), enforced)(
    new Request('https://home-staging.shizuku86.com/assets/app.css', {
      method: 'HEAD',
    }),
    { ASSETS: { fetch: assetFetch } },
  )
  expect(response.body).toBeNull()
  expect(response.headers.get('Content-Type')).toBe('text/css')
  expect(response.headers.get('ETag')).toBe('v1')
  expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff')
})

it('hands each page a fresh nonce of its own, replacing one sent by the browser', async () => {
  const seen: (string | null)[] = []
  const handler = createWebHandler(async (request) => {
    seen.push(request.headers.get(cspNonceHeader))
    return new Response('page', { headers: { 'Content-Type': 'text/html' } })
  }, enforced)
  const assets = {
    ASSETS: { fetch: async () => new Response(null, { status: 404 }) },
  }
  const first = await handler(
    new Request('https://home.shizuku86.com/', {
      headers: { [cspNonceHeader]: 'chosen-by-attacker' },
    }),
    assets,
  )
  const second = await handler(
    new Request('https://home.shizuku86.com/'),
    assets,
  )
  expect(seen[0]).not.toBe('chosen-by-attacker')
  expect(seen[0]).not.toBe(seen[1])
  expect(first.headers.get('Content-Security-Policy')).toContain(
    `'nonce-${seen[0]}'`,
  )
  expect(second.headers.get('Content-Security-Policy')).toContain(
    `'nonce-${seen[1]}'`,
  )
})

it('only reports the policy under the Vite dev server', async () => {
  const response = await createWebHandler(async () => new Response('page'), {
    enforceCsp: false,
  })(new Request('http://localhost:3000/'), {
    ASSETS: { fetch: async () => new Response(null, { status: 404 }) },
  })
  expect(response.headers.get('Content-Security-Policy')).toBeNull()
  expect(response.headers.get('Content-Security-Policy-Report-Only')).toContain(
    "'nonce-",
  )
})
