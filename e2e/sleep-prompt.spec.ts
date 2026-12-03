import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

// おはよう／おやすみ and the prompt that opens every page until the day's
// sleep is recorded, against a mocked API.

type Record = {
  id: string
  sleptAt: string | null
  wokeAt: string | null
  updatedAt?: string
}

async function mockServer(
  page: Page,
  options: { records?: Record[]; prompt?: boolean } = {},
) {
  const server = {
    records: options.records ?? [],
    settings: { dayStartHour: 5, prompt: options.prompt ?? true },
    calls: [] as { method: string; path: string; body?: unknown }[],
  }
  await page.route('**/api/auth/get-session*', (route) =>
    route.fulfill({
      json: {
        user: { id: 'me', name: 'Me', email: 'me@example.invalid' },
        session: { id: 's', userId: 'me', expiresAt: '2099-01-01T00:00:00Z' },
      },
    }),
  )
  await page.route('**/api/v1/**', (route) => route.fulfill({ json: [] }))
  await page.route('**/api/v1/sleep**', async (route) => {
    const request = route.request()
    const method = request.method()
    const path = new URL(request.url()).pathname.replace('/api/v1/sleep', '')
    if (path === '/settings') {
      if (method === 'PUT') server.settings = request.postDataJSON()
      return route.fulfill({ json: server.settings })
    }
    if (method === 'GET') return route.fulfill({ json: server.records })
    const body = request.postDataJSON() as Omit<Record, 'id'> | null
    server.calls.push({ method, path, body: body ?? undefined })
    if (method === 'POST') {
      const record = { id: `r${server.calls.length}`, ...body! }
      server.records.unshift(record)
      return route.fulfill({ status: 201, json: record })
    }
    const id = path.slice(1)
    if (method === 'DELETE') {
      server.records = server.records.filter((r) => r.id !== id)
      return route.fulfill({ status: 204 })
    }
    const record = server.records.find((r) => r.id === id)!
    Object.assign(record, body)
    return route.fulfill({ json: record })
  })
  return server
}

const prompt = (page: Page) => page.getByRole('region', { name: '今日の睡眠' })

test('every page asks first until the day is recorded', async ({ page }) => {
  const server = await mockServer(page)
  await page.goto('/library')
  await expect(prompt(page)).toBeVisible()
  await expect(page.getByTestId('app-body')).toHaveCSS('opacity', '0.4')

  await prompt(page).getByRole('button', { name: 'おはよう' }).click()
  await expect(prompt(page).getByRole('status')).toContainText(
    'に起きたと記録しました。',
  )
  await expect(page.getByTestId('app-body')).toHaveCSS('opacity', '1')
  expect(server.calls).toMatchObject([
    { method: 'POST', path: '', body: { sleptAt: null } },
  ])
  expect(server.calls[0].body).toHaveProperty('wokeAt', expect.any(String))

  // A press by mistake is taken back, and the day is asked again.
  await prompt(page).getByRole('button', { name: '取り消す' }).click()
  await expect(prompt(page)).toContainText('まだ記録していません')
  expect(server.calls[1]).toMatchObject({ method: 'DELETE', path: '/r1' })

  // あとで: not asked again today, even on the next page.
  await prompt(page).getByRole('button', { name: 'あとで' }).click()
  await expect(prompt(page)).toHaveCount(0)
  await page.goto('/people')
  await expect(page.getByTestId('app-body')).toBeVisible()
  await expect(prompt(page)).toHaveCount(0)
})

test('おはよう completes the night that おやすみ began', async ({ page }) => {
  const slept = new Date(Date.now() - 7 * 3_600_000).toISOString()
  // The night began before the day did, so the day is still unrecorded.
  const server = await mockServer(page, {
    records: [{ id: 'night', sleptAt: slept, wokeAt: null }],
  })
  await page.goto('/sleep')
  // The sleep page has the buttons itself and is not covered.
  await expect(prompt(page)).toHaveCount(1)
  await expect(page.getByTestId('app-body')).toHaveCSS('opacity', '1')
  await page.getByRole('button', { name: 'おはよう' }).click()
  await expect(page.getByRole('status').first()).toContainText('起きた')
  expect(server.calls).toMatchObject([
    { method: 'PATCH', path: '/night', body: { sleptAt: slept } },
  ])
  await page.getByRole('button', { name: '取り消す' }).click()
  await expect(page.getByRole('button', { name: '取り消す' })).toHaveCount(0)
  expect(server.calls[1]).toMatchObject({
    method: 'PATCH',
    path: '/night',
    body: { sleptAt: slept, wokeAt: null },
  })
})

test('nothing is asked once recorded, or when turned off', async ({ page }) => {
  await mockServer(page, {
    records: [{ id: 'r', sleptAt: null, wokeAt: new Date().toISOString() }],
  })
  await page.goto('/library')
  await expect(page.getByTestId('app-body')).toBeVisible()
  await expect(prompt(page)).toHaveCount(0)
})

test('the day boundary and the prompt are set in the settings', async ({
  page,
}) => {
  const server = await mockServer(page)
  await page.goto('/settings/sleep')
  await expect(prompt(page)).toBeVisible()
  await page.getByLabel('一日の区切り').selectOption('4')
  await expect(page.getByText('保存しました。')).toBeVisible()
  await page.getByLabel('記録するまで、まず睡眠を聞く').uncheck()
  await expect
    .poll(() => server.settings)
    .toEqual({
      dayStartHour: 4,
      prompt: false,
    })
  await expect(prompt(page)).toHaveCount(0)
  await expect(page.getByTestId('app-body')).toHaveCSS('opacity', '1')
})

test('an edit is not saved over a change made since', async ({ page }) => {
  const at = new Date(Date.now() - 2 * 86_400_000).toISOString()
  const seen = '2026-12-01T00:00:00.000Z'
  await mockServer(page, {
    records: [{ id: 'old', sleptAt: at, wokeAt: null, updatedAt: seen }],
    prompt: false,
  })
  let sent: unknown
  await page.route('**/api/v1/sleep/old', (route) => {
    sent = route.request().postDataJSON()
    return route.fulfill({ status: 409, json: { error: 'Changed' } })
  })
  await page.goto('/sleep')
  await page.getByRole('button', { name: /睡眠記録を編集/ }).click()
  await page.getByRole('button', { name: '保存', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveText(
    '別の画面で記録が変わりました。一覧を更新してください。',
  )
  expect(sent).toMatchObject({ expectedUpdatedAt: seen })
})
