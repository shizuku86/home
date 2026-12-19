import { expect, test } from '@playwright/test'

test('staging web enforces transport and preserves document security headers', async ({
  request,
}) => {
  const origin = process.env.E2E_BASE_URL
  test.skip(
    origin !== 'https://home-staging.shizuku86.com',
    'requires the exact isolated staging web origin',
  )

  for (const path of ['/', '/login', '/security-header-check-missing']) {
    const redirect = await request.get(
      `http://home-staging.shizuku86.com${path}?check=transport`,
      { maxRedirects: 0 },
    )
    expect([301, 302, 307, 308]).toContain(redirect.status())
    expect(redirect.headers().location).toBe(`${origin}${path}?check=transport`)

    const response = await request.get(`${origin}${path}`)
    expect(response.status()).toBe(path.endsWith('missing') ? 404 : 200)
    const headers = response.headers()
    expect(headers['strict-transport-security']).toContain('max-age=31536000')
    expect(headers['x-frame-options']).toBe('DENY')
    expect(headers['x-content-type-options']).toBe('nosniff')
    const csp = headers['content-security-policy']
    expect(csp).toContain("default-src 'self'")
    expect(csp).toMatch(
      /script-src 'self' 'wasm-unsafe-eval' 'nonce-[^']+'(;|$)/,
    )
    expect(csp).not.toMatch(/script-src[^;]*'unsafe-inline'/)
    expect(headers['content-security-policy-report-only']).toBeUndefined()
    expect(headers['permissions-policy']).toContain('camera=(self)')
    expect(headers['permissions-policy']).toContain(
      'publickey-credentials-get=(self)',
    )
  }
})

test('staging pages run under the enforced CSP without violations', async ({
  page,
}) => {
  test.skip(
    process.env.E2E_BASE_URL !== 'https://home-staging.shizuku86.com',
    'requires the exact isolated staging web origin',
  )

  const violations: string[] = []
  page.on('console', (message) => {
    if (/Content Security Policy/i.test(message.text()))
      violations.push(message.text())
  })
  for (const path of ['/', '/login', '/library']) {
    await page.goto(path)
    await page.waitForLoadState('networkidle')
    // The router's own inline scripts ran (they carry the nonce)...
    expect(await page.evaluate(() => '__TSR_ROUTER__' in window)).toBe(true)
    // ...libsodium can compile its WebAssembly...
    expect(
      await page.evaluate(async () => {
        await WebAssembly.compile(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0]))
        return true
      }),
    ).toBe(true)
  }
  expect(violations).toEqual([])
  // ...and a script without the nonce does not run.
  expect(
    await page.evaluate(() => {
      const script = document.createElement('script')
      script.textContent = 'window.__injected = true'
      document.body.append(script)
      return '__injected' in window
    }),
  ).toBe(false)
})

test('staging account reaches only its own records', async ({ page }) => {
  const email = process.env.STAGING_AUTH_ALLOWED_EMAIL
  const password = process.env.STAGING_AUTH_PASSWORD
  const apiOrigin = process.env.STAGING_API_ORIGIN
  test.skip(
    !email || !password || !apiOrigin,
    'staging credentials are required',
  )
  // The records are encrypted in the browser; the server keeps where they
  // are, for the signed-in user only.
  const anonymous = await page.request.get(`${apiOrigin}/api/v1/spaces/items`)
  expect(anonymous.status()).toBe(401)

  const signIn = await page.request.post(
    `${apiOrigin}/api/auth/sign-in/email`,
    {
      data: { email, password },
      headers: { Origin: process.env.E2E_BASE_URL! },
    },
  )
  expect(signIn.ok()).toBeTruthy()
  const items = await page.request.get(`${apiOrigin}/api/v1/spaces/items`)
  expect(items.ok()).toBeTruthy()
  expect(await items.json()).toEqual({ audienceId: null })

  // The session cookie is the web host's alone (`__Host-`, no Domain), and
  // the page's own requests to /api carry it to the API.
  const webHost = new URL(apiOrigin!).hostname
  const cookies = await page.context().cookies()
  expect(
    cookies.find((c) => c.name === '__Host-better-auth.session_token'),
  ).toMatchObject({ domain: webHost, path: '/', secure: true, httpOnly: true })
  expect(cookies.filter((c) => c.domain !== webHost)).toEqual([])
  await page.goto(apiOrigin!)
  expect(
    await page.evaluate(
      async () => (await fetch('/api/v1/spaces/items')).status,
    ),
  ).toBe(200)

  // The API's own host makes no session.
  const elsewhere = await page.request.post(
    'https://api-staging.shizuku86.com/api/auth/sign-in/email',
    {
      data: { email, password },
      headers: { Origin: process.env.E2E_BASE_URL! },
    },
  )
  expect(elsewhere.status()).toBe(403)
})

test('staging keeps public sign-up closed and serves invites', async ({
  page,
}) => {
  const email = process.env.STAGING_AUTH_ALLOWED_EMAIL
  const password = process.env.STAGING_AUTH_PASSWORD
  const apiOrigin = process.env.STAGING_API_ORIGIN
  test.skip(
    !email || !password || !apiOrigin,
    'staging credentials are required',
  )
  const headers = { Origin: process.env.E2E_BASE_URL! }

  // Only a checked invite may create an account.
  const signUp = await page.request.post(
    `${apiOrigin}/api/auth/sign-up/email`,
    {
      data: {
        email: 'not-invited@example.invalid',
        password: 'a long enough password',
        name: 'Not invited',
      },
      headers,
    },
  )
  expect(signUp.ok()).toBeFalsy()
  const redeem = await page.request.post(
    `${apiOrigin}/api/v1/invites/2222222222/redeem`,
    {
      data: {
        name: 'Not invited',
        email: 'not-invited@example.invalid',
        password: 'a long enough password',
      },
      headers,
    },
  )
  expect(redeem.status()).toBe(410)

  const signIn = await page.request.post(
    `${apiOrigin}/api/auth/sign-in/email`,
    { data: { email, password }, headers },
  )
  expect(signIn.ok()).toBeTruthy()
  const invites = await page.request.get(`${apiOrigin}/api/v1/invites`)
  expect(invites.ok()).toBeTruthy()
  expect(await invites.json()).toEqual({ invites: expect.any(Array) })
  // The follow API answers the signed-in user (4.9).
  const people = await page.request.get(`${apiOrigin}/api/v1/follows/people`)
  expect(people.ok()).toBeTruthy()
  expect(await people.json()).toEqual({ people: expect.any(Array) })
})
