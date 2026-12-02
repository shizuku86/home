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
    expect(headers['content-security-policy-report-only']).toContain(
      "default-src 'self'",
    )
    expect(headers['permissions-policy']).toContain('camera=(self)')
    expect(headers['permissions-policy']).toContain(
      'publickey-credentials-get=(self)',
    )
  }
})

test('staging account can access private seeded data', async ({ page }) => {
  const email = process.env.STAGING_AUTH_ALLOWED_EMAIL
  const password = process.env.STAGING_AUTH_PASSWORD
  const apiOrigin = process.env.STAGING_API_ORIGIN
  test.skip(
    !email || !password || !apiOrigin,
    'staging credentials are required',
  )

  const signIn = await page.request.post(
    `${apiOrigin}/api/auth/sign-in/email`,
    {
      data: { email, password },
      headers: { Origin: process.env.E2E_BASE_URL! },
    },
  )
  expect(signIn.ok()).toBeTruthy()

  const items = await page.request.get(`${apiOrigin}/api/v1/items`)
  expect(items.ok()).toBeTruthy()
  expect(await items.json()).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ name: 'Staging security test item' }),
    ]),
  )

  await page.goto('/items')
  await expect(page.getByText('Staging security test item')).toBeVisible()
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
