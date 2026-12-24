import { expect, test } from './support/fixtures'

// Sleep records, against the real API: what the page saves is encrypted
// with the owner's keys, and read back from them.

for (const width of [390, 1280]) {
  test(`sleep records can be created and edited at ${width}px`, async ({
    page,
    owner,
    sleep,
  }) => {
    await page.setViewportSize({ width, height: 800 })
    // The list read fails once when asked to.
    let failNextList = false
    await page.route(/\/api\/v1\/audiences\/[^/]+\/content/, (route) => {
      if (!failNextList) return route.fallback()
      failNextList = false
      return route.fulfill({ status: 500, json: { error: 'temporary' } })
    })
    const records = () => sleep.list()
    await owner.enter(page, '/old/health/sleep')
    // The sleep page is under 健康.
    await expect(
      page
        .getByRole('navigation', { name: 'メインナビゲーション' })
        .getByRole('link', { name: '健康', exact: true }),
    ).toHaveAttribute('aria-current', 'page')
    await expect(
      page
        .getByRole('navigation', { name: '健康ナビゲーション' })
        .getByRole('link', { name: '睡眠', exact: true }),
    ).toHaveAttribute('aria-current', 'page')
    await expect(
      page.getByText('記録はありません。', { exact: true }),
    ).toBeVisible()
    // Each press is passed on to the phones (docs/device-control.md 5).
    const relayed: unknown[] = []
    page.on('request', (request) => {
      if (request.url().endsWith('/api/v1/control/sleep'))
        relayed.push(request.postDataJSON())
    })
    // A time typed under the buttons; the date apart from it.
    await page.getByLabel('時刻', { exact: true }).fill('23:00')
    await page.getByLabel('日付', { exact: true }).fill('2026-11-05')
    await page.getByRole('button', { name: 'おやすみ' }).click()
    await expect(page.getByRole('status').first()).toContainText(
      '23:00に寝たと記録しました。',
    )
    await expect
      .poll(() => relayed)
      .toEqual([{ asleep: true, at: new Date(2026, 10, 5, 23).getTime() }])
    // The fields are cleared for the next time.
    await expect(page.getByLabel('時刻', { exact: true })).toHaveValue('')
    await page.getByLabel('時刻', { exact: true }).fill('07:00')
    await page.getByLabel('日付', { exact: true }).fill('2026-11-06')
    await page.getByRole('button', { name: 'おはよう' }).click()
    await expect(page.getByRole('status').first()).toContainText(
      '07:00に起きたと記録しました。',
    )
    await expect
      .poll(() => relayed.at(-1))
      .toEqual({ asleep: false, at: new Date(2026, 10, 6, 7).getTime() })
    // おはよう completed the night instead of starting another record.
    expect(await records()).toHaveLength(1)
    expect((await records())[0]).toMatchObject({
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
    expect((await records())[0]?.sleptAt).toBeNull()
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
test('sleep page asks anonymous visitors to log in', async ({
  page,
  backend,
}) => {
  expect(backend).toBeDefined()
  // The old address still opens the sleep page.
  await page.goto('/old/sleep')
  await expect(page).toHaveURL(/\/old\/health\/sleep$/)
  await expect(
    page.getByRole('heading', { name: 'ログインが必要です' }),
  ).toBeVisible()
  await expect(page.getByRole('button', { name: 'おはよう' })).toHaveCount(0)
})

test('a sleep is recorded from おやすみ and its length', async ({
  page,
  owner,
  sleep,
}) => {
  await owner.enter(page, '/old/health/sleep')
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
  expect(await sleep.list()).toEqual([
    expect.objectContaining({
      sleptAt: new Date(2026, 10, 7, 23, 30).toISOString(),
      wokeAt: new Date(2026, 10, 8, 6, 45).toISOString(),
    }),
  ])
})

test('a record longer than a day can still be edited', async ({
  page,
  owner,
  sleep,
}) => {
  const record = {
    sleptAt: new Date(2026, 10, 1, 22).toISOString(),
    wokeAt: new Date(2026, 10, 3, 4).toISOString(),
  }
  await sleep.add(record)
  await owner.enter(page, '/old/health/sleep')
  await page.getByRole('button', { name: /の睡眠記録を編集/ }).click()
  const form = page.getByRole('region', { name: '記録を編集' })
  await expect(form.getByLabel('睡眠時間（時間）')).toHaveValue('30')
  await form.getByLabel('おやすみの時刻').fill('23:00')
  await form.getByRole('button', { name: '保存', exact: true }).click()
  await expect(page.getByText('保存しました。')).toBeVisible()
  expect(await sleep.list()).toEqual([
    expect.objectContaining({
      sleptAt: new Date(2026, 10, 1, 23).toISOString(),
      wokeAt: record.wokeAt,
    }),
  ])
})

test('a sleep can be marked a nap, and deleted after asking', async ({
  page,
  owner,
  sleep,
}) => {
  const nap = {
    sleptAt: new Date(2026, 10, 2, 13).toISOString(),
    wokeAt: new Date(2026, 10, 2, 13, 40).toISOString(),
  }
  await sleep.add({
    sleptAt: new Date(2026, 10, 1, 23).toISOString(),
    wokeAt: new Date(2026, 10, 2, 7).toISOString(),
  })
  await sleep.add(nap)
  await owner.enter(page, '/old/health/sleep')
  const napCard = page.locator('article', { hasText: '0時間40分' })
  const napBox = napCard.getByRole('checkbox', { name: /昼寝/ })
  await expect(napBox).not.toBeChecked()
  // The box follows the saved record.
  await napBox.click()
  await expect(page.getByText('昼寝にしました。')).toBeVisible()
  await expect(napBox).toBeChecked()
  expect(await sleep.list()).toEqual([
    expect.objectContaining({ ...nap, nap: true }),
    expect.objectContaining({ nap: false }),
  ])
  // Kept when edited.
  await napCard.getByRole('button', { name: /の睡眠記録を編集/ }).click()
  const form = page.getByRole('region', { name: '記録を編集' })
  await expect(form.getByRole('checkbox', { name: /昼寝/ })).toBeChecked()
  await form.getByRole('button', { name: 'キャンセル' }).click()

  // Deleting asks first; 閉じる leaves the record.
  await napCard.getByRole('button', { name: /の睡眠記録を削除/ }).click()
  const dialog = page.getByRole('dialog', {
    name: /の睡眠記録を削除しますか？/,
  })
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: '閉じる' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.locator('article')).toHaveCount(2)
  // A failed delete keeps the window open, to try again.
  let failNextWrite = true
  await page.route('**/api/v1/sealed-items', (route) => {
    if (route.request().method() !== 'PUT' || !failNextWrite)
      return route.fallback()
    failNextWrite = false
    return route.fulfill({ status: 500, json: { error: 'temporary' } })
  })
  await napCard.getByRole('button', { name: /の睡眠記録を削除/ }).click()
  await dialog.getByRole('button', { name: '削除する' }).click()
  await expect(dialog.getByRole('alert')).toContainText('削除できませんでした')
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: '削除する' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByText('削除しました。')).toBeVisible()
  await expect(page.locator('article')).toHaveCount(1)
  expect(await sleep.list()).toEqual([
    expect.objectContaining({ wokeAt: new Date(2026, 10, 2, 7).toISOString() }),
  ])
})

test('naps alone are still shown by day in the analysis', async ({
  page,
  owner,
  sleep,
}) => {
  const start = new Date()
  start.setDate(start.getDate() - 1)
  start.setHours(13, 0, 0, 0)
  await sleep.add({
    sleptAt: start.toISOString(),
    wokeAt: new Date(start.getTime() + 40 * 60_000).toISOString(),
    nap: true,
  })
  await owner.enter(page, '/old/health/sleep')
  await expect(page.getByTestId('sleep-naps')).toContainText(
    'この期間の昼寝: 1回・合わせて0時間40分',
  )
  await expect(
    page.getByRole('img', { name: '日ごとの睡眠時間' }),
  ).toBeVisible()
  await page.getByText('表で見る').click()
  await expect(
    page.getByRole('cell', { name: '13:00〜13:40（0時間40分）' }),
  ).toBeVisible()
})
