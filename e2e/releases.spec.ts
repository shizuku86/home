import { expect, test } from '@playwright/test'

test('new releases can be reviewed and watches tuned', async ({ page }) => {
  const pageErrors: string[] = []
  page.on('pageerror', (error) => pageErrors.push(error.message))
  await page.route('**/api/auth/get-session*', (route) =>
    route.fulfill({
      json: {
        user: { id: 'u', name: 'Test', email: 'test@example.invalid' },
        session: { id: 's', userId: 'u', expiresAt: '2099-01-01T00:00:00Z' },
      },
    }),
  )
  await page.route('**/api/v1/**', (route) => route.fulfill({ json: [] }))
  const watch = {
    id: 'watch-1',
    kind: 'series',
    query: 'ミハルの戦場',
    origin: 'auto',
    enabled: true,
    lastCheckedAt: null,
  }
  let items = [
    {
      id: 'item-1',
      isbn13: '9784000000001',
      title: 'ミハルの戦場 5',
      authors: '作者A',
      publisher: '小学館',
      publishedDate: '2099-12-10',
      coverImageUrl: null,
      status: 'new',
      watch: { id: 'watch-1', kind: 'series', query: 'ミハルの戦場' },
      foundAt: '2026-11-29T00:00:00Z',
    },
  ]
  const requests: { method: string; url: string; body: unknown }[] = []
  await page.route('**/api/v1/releases**', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    if (request.method() !== 'GET') {
      requests.push({
        method: request.method(),
        url: url.pathname,
        body: request.postDataJSON(),
      })
      if (url.pathname.endsWith('/items/item-1')) items = []
      if (url.pathname.endsWith('/watches/watch-1')) watch.enabled = false
      await route.fulfill(
        url.pathname.endsWith('/watches') && request.method() === 'POST'
          ? { status: 201, json: { ...watch, id: 'watch-2' } }
          : { status: 204 },
      )
      return
    }
    if (url.pathname.endsWith('/watches')) {
      await route.fulfill({ json: [watch] })
      return
    }
    await route.fulfill({
      json: { items, unreadCount: items.length },
    })
  })

  await page.goto('/library?layout=card')
  await page.getByRole('link', { name: '新刊 1件' }).click()
  await expect(page).toHaveURL(/\/library\/releases$/)

  const card = page.getByRole('listitem', { name: 'ミハルの戦場 5' })
  await expect(card).toContainText('2099-12-10 発売予定')
  await expect(card).toContainText('シリーズ「ミハルの戦場」')

  await card.getByRole('button', { name: 'このシリーズを追わない' }).click()
  await expect(
    page.getByRole('status').filter({ hasText: '追わないようにしました' }),
  ).toBeVisible()
  await expect(
    page.getByRole('checkbox', { name: '通知する' }),
  ).not.toBeChecked()

  await card.getByRole('button', { name: '興味なし' }).click()
  await expect(page.getByText('未読の新刊はありません。')).toBeVisible()

  // A chosen view stays chosen when pressed again.
  const all = page.getByRole('radio', { name: '既読も含める' })
  await all.dblclick()
  await expect(all).toBeChecked()
  await expect(
    page.getByRole('heading', { name: '見つかった新刊' }),
  ).toBeVisible()
  await page.getByRole('radio', { name: '未読だけ' }).click()
  await expect(page.getByRole('heading', { name: '未読の新刊' })).toBeVisible()

  await page.getByLabel('追加する種類').selectOption('keyword')
  await page.getByLabel('追加する名前').fill('TypeScript')
  await page.getByRole('button', { name: '追加' }).click()

  expect(requests).toEqual([
    {
      method: 'PATCH',
      url: '/api/v1/releases/watches/watch-1',
      body: { enabled: false },
    },
    {
      method: 'PATCH',
      url: '/api/v1/releases/items/item-1',
      body: { status: 'dismissed' },
    },
    {
      method: 'POST',
      url: '/api/v1/releases/watches',
      body: { kind: 'keyword', query: 'TypeScript' },
    },
  ])
  expect(pageErrors).toEqual([])
})
