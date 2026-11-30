import { expect, test } from '@playwright/test'

for (const width of [390, 1280]) {
  test(`food records can be saved and edited at ${width}px`, async ({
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
    await page.route('**/api/v1/meals*', async (route) => {
      const method = route.request().method()
      if (method === 'POST')
        records.push({ id: 'meal', ...route.request().postDataJSON() })
      await route.fulfill({
        status: method === 'POST' ? 201 : 200,
        json: method === 'POST' ? records[0] : records,
      })
    })
    let cooking = {
      id: 'cooking',
      content: 'カレー',
      amount: 1000,
      recipe: '野菜を煮込む',
      recordedOn: '2026-10-27',
      timesEaten: 0,
      costPerMeal: null as number | null,
    }
    await page.route('**/api/v1/cooking**', async (route) => {
      if (route.request().method() === 'PATCH') {
        cooking = { ...cooking, ...route.request().postDataJSON() }
        cooking.costPerMeal = cooking.timesEaten
          ? cooking.amount / cooking.timesEaten
          : null
      }
      await route.fulfill({
        json: route.request().method() === 'GET' ? [cooking] : cooking,
      })
    })
    await page.goto('/meals')
    await expect(
      page.getByRole('navigation').getByRole('link', { name: '食事・自炊' }),
    ).toHaveAttribute('aria-current', 'page')
    await page.getByRole('button', { name: '食事を登録' }).click()
    await page.getByLabel('食べた内容・料理名').fill('定食')
    await page.getByLabel('金額（円）').fill('800')
    await page.getByRole('button', { name: '保存', exact: true }).click()
    await expect(
      page.getByRole('heading', { name: '定食', exact: true }),
    ).toBeVisible()
    await page.getByRole('button', { name: '自炊記録', exact: true }).click()
    await expect(page.getByText('一食あたり：未計算（0回）')).toBeVisible()
    await page.getByRole('button', { name: 'カレーを編集' }).click()
    await page.getByLabel('食べた回数').fill('3')
    await page.getByRole('button', { name: '保存', exact: true }).click()
    await expect(page.getByText('一食あたり：333.33円')).toBeVisible()
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true)
  })
}

test('a meal gets photos, shrunk before they are sent', async ({ page }) => {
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
  // A 1×1 PNG.
  const pixel = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    'base64',
  )
  const uploads: { type: string; size: number }[] = []
  let record: Record<string, unknown> | null = null
  await page.route('**/api/v1/meals**', async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    if (path.endsWith('/photos') && request.method() === 'POST') {
      uploads.push({
        type: request.headers()['content-type'],
        size: request.postDataBuffer()?.byteLength ?? 0,
      })
      return route.fulfill({
        status: 201,
        json: { id: 'p1', url: 'https://api.shizuku86.com/api/v1/photos/p1' },
      })
    }
    if (request.method() === 'POST') {
      record = { id: 'meal', photos: [], ...request.postDataJSON() }
      return route.fulfill({ status: 201, json: record })
    }
    return route.fulfill({
      json: record
        ? [
            {
              ...record,
              photos: [
                {
                  id: 'p1',
                  url: 'https://api.shizuku86.com/api/v1/photos/p1',
                },
              ],
            },
          ]
        : [],
    })
  })
  await page.route('**/api/v1/photos/p1', (route) =>
    route.fulfill({ body: pixel, contentType: 'image/png' }),
  )
  await page.goto('/meals')
  await page.getByRole('button', { name: '食事を登録' }).click()
  await page.getByLabel('食べた内容・料理名').fill('ラーメン')
  await page.getByLabel('金額（円）').fill('900')
  await page
    .getByLabel('写真を追加')
    .setInputFiles({ name: 'ramen.png', mimeType: 'image/png', buffer: pixel })
  await expect(page.getByRole('img', { name: '追加する写真1' })).toBeVisible()
  await page.getByRole('button', { name: '保存', exact: true }).click()

  await expect(page.getByRole('img', { name: 'ラーメンの写真1' })).toBeVisible()
  // Sent once, as an image made in the browser.
  expect(uploads).toHaveLength(1)
  expect(uploads[0].type).toMatch(/^image\/(webp|jpeg)$/)
  expect(uploads[0].size).toBeGreaterThan(0)
})

test('a photo that failed is sent again without a second record', async ({
  page,
}) => {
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
  const pixel = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    'base64',
  )
  const calls: string[] = []
  let uploads = 0
  await page.route('**/api/v1/meals**', async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    calls.push(`${request.method()} ${path}`)
    if (path.endsWith('/photos')) {
      // The first upload fails; the second goes through.
      if (++uploads === 1) return route.fulfill({ status: 500, json: {} })
      return route.fulfill({
        status: 201,
        json: { id: 'p1', url: 'https://api.shizuku86.com/api/v1/photos/p1' },
      })
    }
    const body =
      request.method() === 'GET'
        ? []
        : { id: 'meal', photos: [], ...request.postDataJSON() }
    await route.fulfill({
      status: request.method() === 'POST' ? 201 : 200,
      json: body,
    })
  })
  await page.route('**/api/v1/photos/*', (route) =>
    route.fulfill({ body: pixel, contentType: 'image/png' }),
  )
  await page.goto('/meals')
  await page.getByRole('button', { name: '食事を登録' }).click()
  await page.getByLabel('食べた内容・料理名').fill('カレー')
  await page.getByLabel('金額（円）').fill('700')
  await page
    .getByLabel('写真を追加')
    .setInputFiles({ name: 'curry.png', mimeType: 'image/png', buffer: pixel })
  await expect(page.getByRole('img', { name: '追加する写真1' })).toBeVisible()
  const save = page.getByRole('button', { name: '保存', exact: true })
  await save.click()
  await expect(page.getByRole('alert')).toContainText('残りを反映します')
  // The form now edits the saved record.
  await expect(page.getByRole('heading', { name: '記録を編集' })).toBeVisible()
  await save.click()
  await expect(page.getByText('保存しました。')).toBeVisible()
  expect(
    calls.filter((call) => call.startsWith('POST /api/v1/meals')).sort(),
  ).toEqual([
    'POST /api/v1/meals',
    'POST /api/v1/meals/meal/photos',
    'POST /api/v1/meals/meal/photos',
  ])
  expect(calls).toContain('PATCH /api/v1/meals/meal')
})
