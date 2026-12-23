import { expect, test } from './support/fixtures'

// 生活 in the new UI (試作): one day from おはよう to おやすみ, against the
// real API. The steps are the morning routine's, kept encrypted with the
// health records; YouTube is never reached.

/** The date this day began on: the sleep day starts at 05:00. */
function thisDay(now = new Date()) {
  const start = new Date(now)
  if (start.getHours() < 5) start.setDate(start.getDate() - 1)
  return `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(start.getDate()).padStart(2, '0')}`
}

test('生活 stands above 蔵書 in the menu and opens the day', async ({
  page,
  owner,
}) => {
  owner.signInBrowser()
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/new')
  const menu = page
    .getByTestId('new-left')
    .getByRole('navigation', { name: 'メニュー' })
  await menu.getByRole('link', { name: '生活' }).click()
  await expect(page).toHaveURL(/\/new\/life$/)
  await owner.unlock(page)
  // The records open after the keys: slow when many tests run at once.
  await expect(page.getByRole('list', { name: '今日の生活' })).toBeVisible({
    timeout: 15_000,
  })
  await expect(
    page.getByRole('heading', { name: '生活', exact: true, level: 1 }),
  ).toBeVisible()
  await expect(menu.getByRole('link', { name: '生活' })).toHaveAttribute(
    'aria-current',
    'page',
  )
})

test('a day is done from おはよう down to おやすみ', async ({
  page,
  owner,
  sleep,
}) => {
  await page.route('https://www.youtube-nocookie.com/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<p>player</p>' }),
  )
  await page.setViewportSize({ width: 1440, height: 900 })
  await owner.enter(page, '/new/life')
  const day = page.getByRole('list', { name: '今日の生活' })
  const step = (name: string) =>
    day.getByRole('listitem', { name, exact: true })
  // おはよう at the top, おやすみ at the foot, the steps between.
  await expect(day.getByRole('listitem')).toHaveCount(9)
  expect(
    await day
      .getByRole('listitem')
      .evaluateAll((items) => items.map((item) => item.ariaLabel)),
  ).toEqual([
    'おはよう',
    '水を飲む',
    'ラジオ体操第一',
    'ラジオ体操第二',
    '顔を洗う',
    'ひげをそる',
    '体重を測る',
    '着替える',
    'おやすみ',
  ])
  const progress = page.getByTestId('life-progress')
  await expect(progress).toHaveText('0 / 9 済み')

  // おはよう goes to the sleep records.
  await step('おはよう').getByRole('button', { name: 'おはよう' }).click()
  await expect(step('おはよう')).toContainText('に起きたと記録しています。')
  await expect(progress).toHaveText('1 / 9 済み')
  expect((await sleep.list())[0]?.wokeAt).toBeTruthy()

  // A step is checked on its circle, and taken back the same way.
  const water = step('水を飲む').getByRole('checkbox', { name: '済んだ' })
  await step('水を飲む').locator('label').click()
  await expect(water).toBeChecked()
  await expect(progress).toHaveText('2 / 9 済み')
  await step('水を飲む').locator('label').click()
  await expect(water).not.toBeChecked()
  await expect(progress).toHaveText('1 / 9 済み')

  // The video opens in a window; YouTube is asked only then.
  const radio = step('ラジオ体操第一')
  await expect(page.locator('iframe')).toHaveCount(0)
  await radio.getByRole('button', { name: '動画を再生' }).click()
  const video = page.getByRole('dialog', { name: 'ラジオ体操第一' })
  await expect(video.locator('iframe')).toHaveAttribute(
    'src',
    /^https:\/\/www\.youtube-nocookie\.com\/embed\/_YZZfaMGEOU\?/,
  )
  await video.getByRole('button', { name: '閉じる' }).click()
  await expect(video).toHaveCount(0)

  // The weight goes to the weight records.
  const weight = step('体重を測る')
  await weight.getByLabel('体重（kg）').fill('62.4')
  await weight.getByRole('button', { name: '記録する' }).click()
  await expect(weight).toContainText('62.40 kg と記録しています。')
  await expect(progress).toHaveText('2 / 9 済み')
  expect(await sleep.weights.list()).toEqual([
    expect.objectContaining({ day: thisDay(), kg: 62.4 }),
  ])

  // The rest, then おやすみ (a new night in the sleep records).
  for (const name of [
    '水を飲む',
    'ラジオ体操第一',
    'ラジオ体操第二',
    '顔を洗う',
    'ひげをそる',
    '着替える',
  ]) {
    await step(name).locator('label').click()
    await expect(
      step(name).getByRole('checkbox', { name: '済んだ' }),
    ).toBeChecked()
  }
  await expect(progress).toHaveText('8 / 9 済み')
  await step('おやすみ').getByRole('button', { name: 'おやすみ' }).click()
  await expect(step('おやすみ')).toContainText('におやすみと記録しています。')
  await expect(progress).toHaveText('9 / 9 済み')
  await expect(
    page.getByText('今日の生活はすべて済みました。おやすみなさい。'),
  ).toBeVisible()
  expect(
    (await sleep.list()).some((night) => night.sleptAt && !night.wokeAt),
  ).toBe(true)
})

test('おはよう is first and おやすみ last, wherever the routine has its おはよう', async ({
  page,
  owner,
  sleep,
}) => {
  // おはよう moved down in the steps, under another name.
  await sleep.routine.saveSteps([
    { id: 'dress', kind: 'check', label: '着替える' },
    { id: 'wake', kind: 'wake', label: 'おはようを記録する' },
    { id: 'tea', kind: 'check', label: 'お茶を飲む' },
  ])
  await page.setViewportSize({ width: 1440, height: 900 })
  await owner.enter(page, '/new/life')
  const day = page.getByRole('list', { name: '今日の生活' })
  const names = () =>
    day
      .getByRole('listitem')
      .evaluateAll((items) => items.map((item) => item.ariaLabel))
  await expect(day.getByRole('listitem')).toHaveCount(4)
  expect(await names()).toEqual([
    'おはよう',
    '着替える',
    'お茶を飲む',
    'おやすみ',
  ])
  await expect(page.getByTestId('life-progress')).toHaveText('0 / 4 済み')

  // No おはよう in the steps at all: still the first line.
  await sleep.routine.saveSteps([
    { id: 'tea', kind: 'check', label: 'お茶を飲む' },
  ])
  await page.reload()
  await expect(day.getByRole('listitem')).toHaveCount(3)
  expect(await names()).toEqual(['おはよう', 'お茶を飲む', 'おやすみ'])
  await day.getByRole('button', { name: 'おはよう' }).click()
  await expect(page.getByTestId('life-progress')).toHaveText('1 / 3 済み')
  // Pressed once, recorded once.
  expect((await sleep.list()).filter((night) => night.wokeAt)).toHaveLength(1)
})

test('おやすみ pressed stays pressed when the records cannot be read again', async ({
  page,
  owner,
  sleep,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await owner.enter(page, '/new/life')
  const night = page
    .getByRole('list', { name: '今日の生活' })
    .getByRole('listitem', { name: 'おやすみ', exact: true })
  const button = night.getByRole('button', { name: 'おやすみ' })
  await expect(button).toBeEnabled()
  // Once the press is being written, the records cannot be read: the
  // reading again after it fails.
  let written = false
  await page.route('**/api/v1/**', (route) => {
    const request = route.request()
    if (request.method() !== 'GET' && request.url().includes('/sealed-items'))
      written = true
    else if (written && request.url().includes('/content')) return route.abort()
    return route.fallback()
  })
  await button.click()
  await expect.poll(async () => (await sleep.list()).length).toBe(1)
  // Reading again failed (and said so); the button stays off.
  await expect(page.getByRole('alert')).toContainText(
    '記録を読み込めませんでした',
  )
  await expect(button).toBeDisabled()
  await button.click({ force: true })
  await page.waitForTimeout(500)
  expect(await sleep.list()).toHaveLength(1)
})
