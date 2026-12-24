import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

// The profile page (docs/e2ee-design.md 4.10): name, self-introduction
// and icon, against a mocked API.

const me = 'me'

async function mockServer(page: Page) {
  const server = {
    profile: { id: me, name: 'Me', bio: '', iconUrl: null as string | null },
    calls: [] as string[],
    icon: undefined as { type: string; size: number } | undefined,
  }
  await page.route('**/api/auth/get-session*', (route) =>
    route.fulfill({
      json: {
        user: { id: me, name: 'Me', email: 'me@example.invalid' },
        session: { id: 's', userId: me, expiresAt: '2099-01-01T00:00:00Z' },
      },
    }),
  )
  await page.route('**/api/v1/**', (route) => route.fulfill({ json: [] }))
  await page.route('**/api/v1/profiles/me**', async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    if (request.method() === 'GET')
      return route.fulfill({ json: server.profile })
    if (request.headers()['x-expected-user'] !== me)
      return route.fulfill({ status: 400, json: { error: 'no' } })
    server.calls.push(`${request.method()} ${path}`)
    if (path.endsWith('/icon')) {
      if (request.method() === 'DELETE') {
        server.profile.iconUrl = null
        return route.fulfill({ status: 204 })
      }
      const body = request.postDataBuffer()!
      server.icon = {
        type: request.headers()['content-type'],
        size: body.length,
      }
      server.profile.iconUrl = 'data:image/png;base64,iVBORw0KGgo='
      return route.fulfill({ json: { iconUrl: server.profile.iconUrl } })
    }
    const body = request.postDataJSON() as { name: string; bio: string }
    server.profile = { ...server.profile, ...body }
    return route.fulfill({ json: { ok: true } })
  })
  return server
}

test('sets a name, a self-introduction and an icon', async ({ page }) => {
  const server = await mockServer(page)
  await page.goto('/old/settings/profile')
  await expect(
    page.getByRole('heading', { name: 'プロフィール' }),
  ).toBeVisible()
  await page.getByLabel('表示名').fill('しずく')
  await page.getByLabel('自己紹介').fill('SFが好き。')
  await page.getByRole('button', { name: '保存する' }).click()
  await expect(page.getByText('保存しました。')).toBeVisible()
  expect(server.profile).toMatchObject({ name: 'しずく', bio: 'SFが好き。' })
  // The account menu at the top right follows at once.
  await page.getByRole('button', { name: 'アカウント' }).click()
  const menu = page.getByRole('navigation', { name: 'アカウントメニュー' })
  await expect(menu.locator('..').getByText('しずく')).toBeVisible()
  await expect(menu.locator('..').getByText('SFが好き。')).toBeVisible()
  await page.keyboard.press('Escape')

  // A photo becomes a small square icon before it is sent.
  const photo = await page.evaluate(async () => {
    const canvas = document.createElement('canvas')
    canvas.width = 900
    canvas.height = 600
    canvas.getContext('2d')!.fillRect(0, 0, 900, 600)
    const blob = await new Promise<Blob>((resolve) =>
      canvas.toBlob((b) => resolve(b!), 'image/png'),
    )
    return [...new Uint8Array(await blob.arrayBuffer())]
  })
  await page.getByLabel('アイコンの画像').setInputFiles({
    name: 'photo.png',
    mimeType: 'image/png',
    buffer: Buffer.from(photo),
  })
  await expect(page.getByText('アイコンを変えました。')).toBeVisible()
  expect(server.icon?.type).toMatch(/^image\/(webp|jpeg)$/)
  expect(server.icon!.size).toBeLessThan(256 * 1024)
  await page.getByRole('button', { name: '外す' }).click()
  await expect(page.getByText('アイコンを外しました。')).toBeVisible()
  expect(server.calls).toEqual([
    'PUT /api/v1/profiles/me',
    'PUT /api/v1/profiles/me/icon',
    'DELETE /api/v1/profiles/me/icon',
  ])
})

test('the account menu reads the profile again when opened', async ({
  page,
}) => {
  const server = await mockServer(page)
  server.profile = { ...server.profile, name: 'しずく', bio: 'SFが好き。' }
  let fail = true
  await page.route('**/api/v1/profiles/me', (route) =>
    fail ? route.fulfill({ status: 500, json: {} }) : route.fallback(),
  )
  const failed = page.waitForResponse(
    (response) =>
      response.url().endsWith('/profiles/me') && response.status() === 500,
  )
  await page.goto('/old')
  await failed
  await expect(page.getByRole('button', { name: 'アカウント' })).toBeVisible()
  fail = false
  await page.getByRole('button', { name: 'アカウント' }).click()
  const menu = page.getByRole('navigation', { name: 'アカウントメニュー' })
  await expect(menu.locator('..').getByText('SFが好き。')).toBeVisible()
})

test('refuses an empty name and a long self-introduction', async ({ page }) => {
  await mockServer(page)
  await page.goto('/old/settings/profile')
  await page.getByLabel('表示名').fill('   ')
  await expect(page.getByRole('button', { name: '保存する' })).toBeDisabled()
  await page.getByLabel('表示名').fill('しずく')
  await page.getByLabel('自己紹介').fill('あ'.repeat(401))
  await expect(page.getByText('401/400文字')).toBeVisible()
  await expect(page.getByRole('button', { name: '保存する' })).toBeDisabled()
})
