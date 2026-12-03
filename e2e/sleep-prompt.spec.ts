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
  options: { records?: Record[]; prompt?: boolean; bedtimeLock?: boolean } = {},
) {
  const server = {
    records: options.records ?? [],
    settings: {
      dayStartHour: 5,
      prompt: options.prompt ?? true,
      bedtimeLock: options.bedtimeLock ?? false,
    },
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
    if (path === '/wake') {
      // As the server: the latest open night of the past day, if any.
      const wokeAt = (body as { wokeAt: string }).wokeAt
      const night = server.records.find(
        (r) =>
          r.sleptAt &&
          !r.wokeAt &&
          Date.parse(wokeAt) - Date.parse(r.sleptAt) > 0 &&
          Date.parse(wokeAt) - Date.parse(r.sleptAt) < 86_400_000,
      )
      if (night) {
        night.wokeAt = wokeAt
        return route.fulfill({ json: { kind: 'completed', record: night } })
      }
      const record = { id: `r${server.calls.length}`, sleptAt: null, wokeAt }
      server.records.unshift(record)
      return route.fulfill({
        status: 201,
        json: { kind: 'created', record },
      })
    }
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
  const body = page.getByTestId('app-body')
  await expect(body).toHaveCSS('opacity', '0.4')
  // Faded and out of reach: nothing in it can be pressed.
  await expect(body).toHaveAttribute('inert', '')
  await expect(
    page
      .getByRole('link', { name: '蔵書', exact: true, includeHidden: true })
      .click({ timeout: 1_000 }),
  ).rejects.toThrow()
  await expect(page).toHaveURL(/\/library$/)

  await prompt(page).getByRole('button', { name: 'おはよう' }).click()
  await expect(prompt(page).getByRole('status')).toContainText(
    'に起きたと記録しました。',
  )
  await expect(body).toHaveCSS('opacity', '1')
  await expect(body).not.toHaveAttribute('inert')
  expect(server.calls).toMatchObject([{ method: 'POST', path: '/wake' }])
  expect(server.calls[0].body).toHaveProperty('wokeAt', expect.any(String))

  // A press by mistake is taken back, and the day is asked again.
  await prompt(page).getByRole('button', { name: '取り消す' }).click()
  await expect(prompt(page)).toContainText('まだ記録していません')
  expect(server.calls[1]).toMatchObject({ method: 'DELETE', path: '/r1' })

  await expect(body).toHaveAttribute('inert', '')

  // The settings stay open, so the prompt can be turned off.
  await page.getByRole('button', { name: 'アカウント' }).click()
  await page
    .getByRole('navigation', { name: 'アカウントメニュー' })
    .getByRole('link', { name: '設定' })
    .click()
  await expect(page).toHaveURL(/\/settings$/)
  await expect(prompt(page)).toBeVisible()
  await expect(body).not.toHaveAttribute('inert')
})

test('after おやすみ nothing else is used until おはよう', async ({ page }) => {
  const server = await mockServer(page, { bedtimeLock: true })
  await page.goto('/library')
  await prompt(page).getByRole('button', { name: 'おやすみ' }).click()
  await expect(prompt(page).getByRole('heading')).toHaveText('おやすみ中です')
  const body = page.getByTestId('app-body')
  await expect(body).toHaveAttribute('inert', '')
  await expect(
    prompt(page).getByRole('button', { name: 'おやすみ' }),
  ).toHaveCount(0)
  // Still closed on opening the app again, the sleep page too.
  await page.goto('/sleep')
  await expect(prompt(page).getByRole('heading')).toHaveText('おやすみ中です')
  await expect(body).toHaveAttribute('inert', '')
  await page.reload()
  await expect(prompt(page).getByRole('heading')).toHaveText('おやすみ中です')
  await expect(body).toHaveAttribute('inert', '')
  await prompt(page).getByRole('button', { name: 'おはよう' }).click()
  await expect(body).not.toHaveAttribute('inert')
  expect(server.calls.map((call) => call.method)).toEqual(['POST', 'POST'])
})

test('おはよう completes the night that おやすみ began', async ({ page }) => {
  // 07:00, after a night from midnight: the day (from 05:00) has nothing.
  const morning = new Date()
  morning.setHours(7, 0, 0, 0)
  await page.clock.setFixedTime(morning)
  const slept = new Date(morning.getTime() - 7 * 3_600_000).toISOString()
  // The night began before the day did, so the day is still unrecorded.
  const server = await mockServer(page, {
    records: [{ id: 'night', sleptAt: slept, wokeAt: null }],
  })
  await page.goto('/sleep')
  // The sleep page is closed like any other until the day is recorded.
  await expect(page.getByTestId('app-body')).toHaveAttribute('inert', '')
  await prompt(page).getByRole('button', { name: 'おはよう' }).click()
  await expect(prompt(page).getByRole('status')).toContainText('起きた')
  await expect(page.getByTestId('app-body')).not.toHaveAttribute('inert')
  expect(server.calls).toMatchObject([{ method: 'POST', path: '/wake' }])
  await prompt(page).getByRole('button', { name: '取り消す' }).click()
  await expect(
    prompt(page).getByRole('button', { name: '取り消す' }),
  ).toHaveCount(0)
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
  await page.getByLabel('記録するまで、ほかの機能を使えなくする').uncheck()
  await expect(page.getByText('保存しました。')).toBeVisible()
  await page.getByLabel('おやすみのあとは、おはようまで使えなくする').check()
  await expect
    .poll(() => server.settings)
    .toEqual({
      dayStartHour: 4,
      prompt: false,
      bedtimeLock: true,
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

test('a night left open for days still keeps the app closed', async ({
  page,
}) => {
  const slept = new Date(Date.now() - 50 * 3_600_000).toISOString()
  const server = await mockServer(page, {
    bedtimeLock: true,
    records: [{ id: 'old', sleptAt: slept, wokeAt: null }],
  })
  await page.goto('/library')
  await expect(prompt(page).getByRole('heading')).toHaveText('おやすみ中です')
  await prompt(page).getByRole('button', { name: 'おはよう' }).click()
  await expect(page.getByTestId('app-body')).not.toHaveAttribute('inert')
  // Too long for one night: recorded on its own.
  expect(server.calls).toMatchObject([{ method: 'POST', path: '/wake' }])
  expect(server.records.map((r) => r.id)).toEqual(['r1', 'old'])
})

test('a waking time recorded alone joins the night before', async ({
  page,
}) => {
  const night = {
    id: 'night',
    sleptAt: new Date(Date.now() - 30 * 3_600_000).toISOString(),
    wokeAt: null,
  }
  const wake = {
    id: 'wake',
    sleptAt: null,
    wokeAt: new Date(Date.now() - 22 * 3_600_000).toISOString(),
  }
  const server = await mockServer(page, {
    records: [wake, night],
    prompt: false,
  })
  let merged: unknown
  await page.route('**/api/v1/sleep/merge', (route) => {
    merged = route.request().postDataJSON()
    server.records = [{ ...night, wokeAt: wake.wokeAt }]
    return route.fulfill({ json: server.records[0] })
  })
  await page.goto('/sleep')
  await expect(page.locator('article')).toHaveCount(2)
  // Only the waking time is offered to join the night before it.
  await expect(
    page.getByRole('button', { name: '前の就寝とまとめる' }),
  ).toHaveCount(1)
  await page.getByRole('button', { name: '前の就寝とまとめる' }).click()
  await expect(page.getByText('ひとつの記録にまとめました。')).toBeVisible()
  expect(merged).toEqual({ nightId: 'night', wakeId: 'wake' })
  await expect(page.locator('article')).toHaveCount(1)
})
