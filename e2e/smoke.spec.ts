import { expect, test } from '@playwright/test'

/**
 * Run against production (no E2E_BASE_URL): after a deploy. Locally and in
 * CI the suite runs against a local build, and the checks that ask the
 * production API and the other domain directly are skipped: those runs
 * reach nothing outside the machine.
 */
const againstProduction = !process.env.E2E_BASE_URL

test('public pages are available', async ({ page }) => {
  await page.goto('/old')
  await expect(page.locator('main')).toBeVisible()

  await page.goto('/login')
  // Nobody's address is filled in for them.
  await expect(page.locator('input[type="email"]')).toHaveValue('')
  await expect(page.locator('input[type="password"]')).toBeVisible()
  await expect(
    page.getByText('Passkey', { exact: false }).first(),
  ).toBeVisible()
  await expect(page.getByText('home@shizuku86.com')).toHaveCount(0)
})

test('the login page fits a phone screen, the footer in it', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/login')
  await expect(page.locator('footer')).toBeInViewport({ ratio: 1 })
  expect(
    await page.evaluate(
      () => document.documentElement.scrollHeight <= window.innerHeight,
    ),
  ).toBe(true)
})

for (const path of [
  '/settings',
  '/settings/security',
  '/library',
  '/library/not-a-real-book',
]) {
  test(`${path} does not expose private content without a session`, async ({
    page,
  }) => {
    await page.goto(path)
    await expect(page.getByRole('link', { name: /ログイン/ })).toBeVisible()
    await expect(page.getByText('home@shizuku86.com')).toHaveCount(0)
  })
}

test('API health check succeeds', async ({ request }) => {
  test.skip(!againstProduction, 'production only')
  const response = await request.get('https://api.shizuku86.com/api/v1/health')
  expect(response.ok()).toBeTruthy()
  expect(response.headers()['content-type']).toMatch(/application\/json/)
})

test('alternate domain redirects to the canonical domain', async ({
  request,
}) => {
  test.skip(!againstProduction, 'production only')
  const response = await request.get('https://sizuku86.com', {
    maxRedirects: 0,
  })
  expect(response.status()).toBe(308)
  expect(response.headers().location).toBe('https://shizuku86.com/')
})

// The footer shows the commit the deployed build was made from. After a
// deploy, it must be the commit the workflow deployed.
test('footer shows the deployed commit', async ({ page }) => {
  const expected = process.env.EXPECTED_COMMIT
  test.skip(!expected, 'only after a deploy')
  await page.goto('/login')
  const link = page.locator('footer a', { hasText: '配信中のコミット' })
  await expect(link).toHaveAttribute('href', new RegExp(`/commit/${expected}$`))
})
