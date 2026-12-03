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
      if (
        method === 'GET' &&
        failNextList &&
        // The list itself, not the analysis or the buttons' state.
        route.request().url().includes('limit=50')
      ) {
        failNextList = false
        return route.fulfill({ status: 500, json: { error: 'temporary' } })
      }
      if (route.request().url().endsWith('/wake')) {
        const { wokeAt } = route.request().postDataJSON() as {
          wokeAt: string
        }
        records[0].wokeAt = wokeAt
        return route.fulfill({
          json: { kind: 'completed', record: records[0] },
        })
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
    await expect(
      page.getByText('記録はありません。', { exact: true }),
    ).toBeVisible()
    // A time typed under the buttons; the date apart from it.
    await page.getByLabel('時刻', { exact: true }).fill('23:00')
    await page.getByLabel('日付', { exact: true }).fill('2026-11-05')
    await page.getByRole('button', { name: 'おやすみ' }).click()
    await expect(page.getByRole('status').first()).toContainText(
      '23:00に寝たと記録しました。',
    )
    // The fields are cleared for the next time.
    await expect(page.getByLabel('時刻', { exact: true })).toHaveValue('')
    await page.getByLabel('時刻', { exact: true }).fill('07:00')
    await page.getByLabel('日付', { exact: true }).fill('2026-11-06')
    await page.getByRole('button', { name: 'おはよう' }).click()
    await expect(page.getByRole('status').first()).toContainText(
      '07:00に起きたと記録しました。',
    )
    // おはよう completed the night instead of starting another record.
    expect(records).toHaveLength(1)
    expect(records[0]).toMatchObject({
      sleptAt: new Date(2026, 10, 5, 23).toISOString(),
      wokeAt: new Date(2026, 10, 6, 7).toISOString(),
    })
    await expect(page.locator('article')).toHaveCount(1)
    // A card is one sleep, its length first.
    await expect(page.locator('article')).toContainText('8時間00分')
    await expect(page.locator('article')).toContainText('11/5（木）23:00')
    await expect(page.locator('article')).toContainText('11/6（金）07:00')

    await page.getByRole('button', { name: /の睡眠記録を編集/ }).click()
    const form = page.getByRole('region', { name: '記録を編集' })
    await expect(form.getByLabel('おやすみの時刻')).toHaveValue('23:00')
    await expect(form.getByLabel('おやすみの日付')).toHaveValue('2026-11-05')
    await expect(form.getByLabel('睡眠時間（時間）')).toHaveValue('8')
    // A longer sleep moves おはよう.
    await form.getByLabel('睡眠時間（時間）').fill('9')
    await form.getByLabel('睡眠時間（分）').fill('30')
    await expect(form.getByLabel('おはようの時刻')).toHaveValue('08:30')
    await expect(form.getByLabel('おはようの日付')).toHaveValue('2026-11-06')
    await form.getByLabel('おはようの時刻').fill('22:00')
    await form.getByLabel('おはようの日付').fill('2026-11-05')
    await form.getByRole('button', { name: '保存', exact: true }).click()
    await expect(form.getByRole('alert')).toHaveText(
      'おはようは、おやすみより後にしてください。',
    )
    await form.getByLabel('おやすみの時刻').fill('')
    await form.getByLabel('おはようの時刻').fill('')
    await form.getByRole('button', { name: '保存', exact: true }).click()
    await expect(form.getByRole('alert')).toHaveText(
      'おやすみかおはようの時刻を入力してください。',
    )
    await form.getByLabel('おはようの日付').fill('2026-11-06')
    await form.getByLabel('おはようの時刻').fill('08:00')
    await form.getByRole('button', { name: '保存', exact: true }).click()
    await expect(page.locator('article')).toContainText('おやすみが未記録')
    expect(records[0]?.sleptAt).toBeNull()
    await expect(page.locator('article')).toContainText('11/6（金）08:00')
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
  await expect(page.getByRole('button', { name: 'おはよう' })).toHaveCount(0)
})

test('a sleep is recorded from おやすみ and its length', async ({ page }) => {
  await page.route('**/api/auth/get-session*', (route) =>
    route.fulfill({
      json: {
        user: { id: 'owner', name: 'Test', email: 'test@example.invalid' },
        session: {
          id: 's',
          userId: 'owner',
          expiresAt: '2099-01-01T00:00:00Z',
        },
      },
    }),
  )
  const posted: unknown[] = []
  await page.route('**/api/v1/sleep**', async (route) => {
    if (route.request().method() === 'POST') {
      posted.push(route.request().postDataJSON())
      return route.fulfill({ status: 201, json: { id: 'new' } })
    }
    return route.fulfill({ json: [] })
  })
  await page.goto('/sleep')
  const open = page.getByRole('button', {
    name: '睡眠時間で記録する',
  })
  await open.click()
  const form = page.getByRole('region', { name: '睡眠を記録' })
  // Closed only by its own button, and opened again empty.
  await form.getByLabel('おやすみの時刻').fill('22:00')
  await form.getByRole('button', { name: 'キャンセル' }).click()
  await expect(form).toHaveCount(0)
  await open.click()
  await expect(form.getByLabel('おやすみの時刻')).toHaveValue('')
  await form.getByLabel('おやすみの時刻').fill('23:30')
  await form.getByLabel('おやすみの日付').fill('2026-11-07')
  await form.getByLabel('睡眠時間（時間）').fill('7')
  await form.getByLabel('睡眠時間（分）').fill('15')
  await expect(form.getByLabel('おはようの時刻')).toHaveValue('06:45')
  await expect(form.getByLabel('おはようの日付')).toHaveValue('2026-11-08')
  await form.getByRole('button', { name: '記録する' }).click()
  await expect(page.getByText('記録しました。')).toBeVisible()
  await expect(form).toHaveCount(0)
  expect(posted).toEqual([
    {
      sleptAt: new Date(2026, 10, 7, 23, 30).toISOString(),
      wokeAt: new Date(2026, 10, 8, 6, 45).toISOString(),
    },
  ])
})

test('a record longer than a day can still be edited', async ({ page }) => {
  await page.route('**/api/auth/get-session*', (route) =>
    route.fulfill({
      json: {
        user: { id: 'owner', name: 'Test', email: 'test@example.invalid' },
        session: {
          id: 's',
          userId: 'owner',
          expiresAt: '2099-01-01T00:00:00Z',
        },
      },
    }),
  )
  const record = {
    id: 'long',
    sleptAt: new Date(2026, 10, 1, 22).toISOString(),
    wokeAt: new Date(2026, 10, 3, 4).toISOString(),
  }
  let patched: unknown
  await page.route('**/api/v1/sleep**', async (route) => {
    if (route.request().method() === 'PATCH') {
      patched = route.request().postDataJSON()
      return route.fulfill({ json: record })
    }
    return route.fulfill({ json: [record] })
  })
  await page.goto('/sleep')
  await page.getByRole('button', { name: /の睡眠記録を編集/ }).click()
  const form = page.getByRole('region', { name: '記録を編集' })
  await expect(form.getByLabel('睡眠時間（時間）')).toHaveValue('30')
  await form.getByLabel('おやすみの時刻').fill('23:00')
  await form.getByRole('button', { name: '保存', exact: true }).click()
  await expect(page.getByText('保存しました。')).toBeVisible()
  expect(patched).toMatchObject({
    sleptAt: new Date(2026, 10, 1, 23).toISOString(),
    wokeAt: record.wokeAt,
  })
})
