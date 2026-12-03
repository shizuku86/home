import { expect, test } from '@playwright/test'

for (const width of [390, 1280]) {
  test(`sleep records can be created and edited at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 })
    await page.route('**/api/auth/get-session*', (route) =>
      route.fulfill({
        json: {
          user: { id: 'owner', name: 'Test', email: 'test@example.invalid' },
          session: {
            id: 'session',
            userId: 'owner',
            expiresAt: '2099-01-01T00:00:00Z',
          },
        },
      }),
    )
    const records: Record<string, unknown>[] = []
    let failNextList = false
    await page.route('**/api/v1/sleep**', async (route) => {
      const method = route.request().method()
      if (method === 'GET' && failNextList) {
        failNextList = false
        return route.fulfill({ status: 500, json: { error: 'temporary' } })
      }
      if (method === 'POST')
        records.push({ id: 'sleep', ...route.request().postDataJSON() })
      if (method === 'PATCH')
        Object.assign(records[0], route.request().postDataJSON())
      await route.fulfill({
        status: method === 'POST' ? 201 : 200,
        json: method === 'GET' ? records : records[0],
      })
    })
    await page.goto('/sleep')
    await expect(
      page.getByRole('navigation').getByRole('link', { name: '睡眠DB' }),
    ).toHaveAttribute('aria-current', 'page')
    await expect(page.getByText('記録はありません。')).toBeVisible()
    await page.getByRole('button', { name: '時刻を指定して登録' }).click()
    await page.getByRole('button', { name: '保存', exact: true }).click()
    await expect(page.getByRole('alert')).toHaveText(
      '寝た時間か起きた時間のどちらかを入力してください。',
    )
    await page.getByLabel('寝た時間', { exact: true }).fill('2026-11-05T23:00')
    await page
      .getByLabel('起きた時間', { exact: true })
      .fill('2026-11-05T22:00')
    await page.getByRole('button', { name: '保存', exact: true }).click()
    await expect(page.getByRole('alert')).toHaveText(
      '起きた時間は寝た時間より後にしてください。',
    )
    expect(records).toHaveLength(0)
    await page
      .getByLabel('起きた時間', { exact: true })
      .fill('2026-11-06T07:00')
    await page.getByRole('button', { name: '保存', exact: true }).click()
    await expect(page.locator('article')).toHaveCount(1)
    await page.getByRole('button', { name: /の睡眠記録を編集/ }).click()
    await expect(page.getByLabel('寝た時間', { exact: true })).toHaveValue(
      '2026-11-05T23:00',
    )
    await page
      .getByLabel('起きた時間', { exact: true })
      .fill('2026-11-06T08:00')
    await page.getByLabel('寝た時間', { exact: true }).fill('')
    await page.getByRole('button', { name: '保存', exact: true }).click()
    await expect(page.locator('article')).toContainText('寝た時間：未記録')
    expect(records[0]?.sleptAt).toBeNull()
    await expect(page.locator('article')).toContainText('8:00:00')
    failNextList = true
    await page.getByRole('button', { name: '一覧を更新' }).click()
    await expect(page.getByRole('alert')).toHaveText(
      '通信に失敗しました。もう一度お試しください。',
    )
    await expect(page.locator('article')).toHaveCount(0)
    await page.getByRole('button', { name: '一覧を更新' }).click()
    await expect(page.getByRole('alert')).toHaveCount(0)
    await expect(page.locator('article')).toHaveCount(1)
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true)
  })
}
test('sleep page asks anonymous visitors to log in', async ({ page }) => {
  await page.route('**/api/auth/get-session*', (route) =>
    route.fulfill({ json: null }),
  )
  await page.goto('/sleep')
  await expect(
    page.getByRole('heading', { name: 'ログインが必要です' }),
  ).toBeVisible()
  await expect(
    page.getByRole('button', { name: '時刻を指定して登録' }),
  ).toHaveCount(0)
})
