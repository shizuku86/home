import { expect, test } from '@playwright/test'

test('items can be created, edited, acknowledged and deleted from the web', async ({
  page,
}) => {
  let item: Record<string, unknown> | null = null
  await page.route('**/api/auth/get-session*', (route) =>
    route.fulfill({
      json: {
        user: { id: 'test-user', name: 'Test', email: 'test@example.invalid' },
        session: {
          id: 'test-session',
          userId: 'test-user',
          expiresAt: '2099-01-01T00:00:00Z',
        },
      },
    }),
  )
  await page.route('**/api/v1/items**', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    if (request.method() === 'GET')
      return route.fulfill({ json: item ? [item] : [] })
    if (request.method() === 'POST' && url.pathname.endsWith('/acknowledge')) {
      item = { ...item, notifiedAt: '2026-10-27T00:00:00Z' }
    } else if (request.method() === 'POST') {
      item = {
        ...request.postDataJSON(),
        id: 'test-item',
        remindAt: '2020-01-01T00:00:00Z',
        notifiedAt: null,
      }
    } else if (request.method() === 'PATCH') {
      expect(request.postDataJSON()).toEqual({ name: '編集した牛乳' })
      item = { ...item, ...request.postDataJSON() }
    } else if (request.method() === 'DELETE') {
      item = null
      return route.fulfill({ status: 204 })
    }
    return route.fulfill({ json: item })
  })
  await page.goto('/')
  await page
    .getByRole('navigation', { name: 'メインナビゲーション' })
    .getByRole('link', { name: '日用品・食品' })
    .click()
  await expect(page.getByText('該当する品目はありません。')).toBeVisible()
  await page.getByRole('button', { name: '品目を登録', exact: true }).click()
  await page.getByLabel('品名', { exact: true }).fill('牛乳')
  await page.getByLabel('使用日数（任意）', { exact: true }).fill('3')
  await page.getByLabel('使用開始日時（任意）').fill('2020-01-01T09:00')
  await page.getByRole('button', { name: '保存', exact: true }).click()
  await expect(
    page.getByRole('heading', { name: '牛乳', exact: true }),
  ).toBeVisible()
  await page.getByRole('button', { name: '通知を確認済みにする' }).click()
  await expect(
    page.getByRole('button', { name: '通知を確認済みにする' }),
  ).toHaveCount(0)
  await page.getByRole('button', { name: '編集', exact: true }).click()
  await page.getByLabel('品名', { exact: true }).fill('編集した牛乳')
  await page.getByRole('button', { name: '保存', exact: true }).click()
  await expect(
    page.getByRole('heading', { name: '編集した牛乳' }),
  ).toBeVisible()
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: '削除', exact: true }).click()
  await expect(page.getByText('該当する品目はありません。')).toBeVisible()
})

test('items require login', async ({ page }) => {
  await page.route('**/api/auth/get-session*', (route) =>
    route.fulfill({ json: null }),
  )
  await page.goto('/items')
  await expect(page.getByRole('link', { name: 'ログインへ' })).toBeVisible()
  await expect(page.getByRole('button', { name: '品目を登録' })).toHaveCount(0)
})
