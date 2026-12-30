import { Food } from './support/food'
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
  await page.goto('/')
  const menu = page
    .getByTestId('new-left')
    .getByRole('navigation', { name: 'メニュー' })
  await menu.getByRole('link', { name: '生活' }).click()
  await expect(page).toHaveURL(/\/life$/)
  // Reached from the menu, the password form can be drawn again just
  // after it appears (the keys still being read), losing what was typed:
  // typed again until the records open.
  await expect(async () => {
    await owner.unlock(page)
    await expect(page.getByRole('list', { name: '今日の生活' })).toBeVisible({
      timeout: 5_000,
    })
  }).toPass({ timeout: 30_000 })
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
  await owner.enter(page, '/life')
  const day = page.getByRole('list', { name: '今日の生活' })
  const step = (name: string) =>
    day.getByRole('listitem', { name, exact: true })
  // おはよう at the top, おやすみ at the foot, the steps between.
  const lines = day.locator(':scope > li')
  await expect(lines).toHaveCount(14)
  expect(
    await lines.evaluateAll((items) => items.map((item) => item.ariaLabel)),
  ).toEqual([
    'おはよう',
    '水を飲む',
    'ラジオ体操第一',
    'ラジオ体操第二',
    '顔を洗う',
    'ひげをそる',
    '体重を測る',
    '着替える',
    '食事',
    'ガム',
    '散歩',
    '読書',
    '掃除',
    'おやすみ',
  ])
  const progress = page.getByTestId('life-progress')
  await expect(progress).toHaveText('0 / 10 済み')

  // おはよう goes to the sleep records.
  await step('おはよう').getByRole('button', { name: 'おはよう' }).click()
  await expect(step('おはよう')).toContainText('に起きたと記録しています。')
  await expect(progress).toHaveText('1 / 10 済み')
  expect((await sleep.list())[0]?.wokeAt).toBeTruthy()

  // A step is checked on its circle, and taken back the same way.
  const water = step('水を飲む').getByRole('checkbox', { name: '済んだ' })
  await step('水を飲む').locator('label').click()
  await expect(water).toBeChecked()
  await expect(progress).toHaveText('2 / 10 済み')
  await step('水を飲む').locator('label').click()
  await expect(water).not.toBeChecked()
  await expect(progress).toHaveText('1 / 10 済み')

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
  await expect(progress).toHaveText('2 / 10 済み')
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
  await expect(progress).toHaveText('8 / 10 済み')
  // 掃除 is done once all its chores are.
  const chores = step('掃除').getByRole('list', { name: '今日の掃除' })
  for (const chore of await chores.locator('label').all()) {
    await chore.click()
    await expect(chore.getByRole('checkbox')).toBeChecked()
  }
  await expect(progress).toHaveText('9 / 10 済み')
  await step('おやすみ').getByRole('button', { name: 'おやすみ' }).click()
  await expect(step('おやすみ')).toContainText('におやすみと記録しています。')
  await expect(progress).toHaveText('10 / 10 済み')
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
  await owner.enter(page, '/life')
  const day = page.getByRole('list', { name: '今日の生活' })
  const lines = day.locator(':scope > li')
  const names = () =>
    lines.evaluateAll((items) => items.map((item) => item.ariaLabel))
  await expect(lines).toHaveCount(9)
  expect(await names()).toEqual([
    'おはよう',
    '着替える',
    'お茶を飲む',
    '食事',
    'ガム',
    '散歩',
    '読書',
    '掃除',
    'おやすみ',
  ])
  await expect(page.getByTestId('life-progress')).toHaveText('0 / 5 済み')

  // No おはよう in the steps at all: still the first line.
  await sleep.routine.saveSteps([
    { id: 'tea', kind: 'check', label: 'お茶を飲む' },
  ])
  await page.reload()
  await expect(lines).toHaveCount(8)
  expect(await names()).toEqual([
    'おはよう',
    'お茶を飲む',
    '食事',
    'ガム',
    '散歩',
    '読書',
    '掃除',
    'おやすみ',
  ])
  await day.getByRole('button', { name: 'おはよう' }).click()
  await expect(page.getByTestId('life-progress')).toHaveText('1 / 4 済み')
  // Pressed once, recorded once.
  expect((await sleep.list()).filter((night) => night.wokeAt)).toHaveLength(1)
})

test('おやすみ pressed stays pressed when the records cannot be read again', async ({
  page,
  owner,
  sleep,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await owner.enter(page, '/life')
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

test('食事 and 掃除 are kept in their own records from 生活', async ({
  page,
  owner,
  sleep,
}) => {
  const food = await Food.of(owner)
  await food.add('meals', {
    content: 'パン',
    amount: 150,
    recordedOn: thisDay(),
  })
  // Another day's meal is not today's.
  await food.add('meals', {
    content: 'カレー',
    amount: 800,
    recordedOn: '2026-01-01',
  })
  await sleep.cleaning.saveChores([
    { id: 'vacuum', label: '掃除機をかける' },
    { id: 'trash', label: 'ゴミを出す' },
  ])
  await page.setViewportSize({ width: 1440, height: 900 })
  await owner.enter(page, '/life')
  const day = page.getByRole('list', { name: '今日の生活' })
  const step = (name: string) =>
    day.getByRole('listitem', { name, exact: true })

  // 食事: today's meals, and one more recorded in a window.
  const meals = step('食事')
  const list = meals.getByRole('list', { name: '今日の食事' })
  await expect(list.getByRole('listitem')).toHaveText(['パン150円'])
  await meals.getByRole('button', { name: '食事を記録' }).click()
  const adding = page.getByRole('dialog', { name: '食事を記録' })
  await adding.getByLabel('食べた内容').fill('うどん')
  await adding.getByLabel('金額（円）').fill('1.5')
  await expect(adding.getByRole('alert')).toHaveText(
    '金額は 0 以上の整数で入れてください。',
  )
  await expect(adding.getByRole('button', { name: '記録する' })).toBeDisabled()
  await adding.getByLabel('金額（円）').fill('600')
  // Not without saying which meal it was.
  await expect(adding.getByRole('button', { name: '記録する' })).toBeDisabled()
  await adding
    .getByRole('radiogroup', { name: 'どの食事' })
    .getByText('昼食')
    .click()
  await adding.getByRole('button', { name: '記録する' }).click()
  await expect(adding).toHaveCount(0)
  await expect(meals.getByRole('status')).toHaveText('食事を記録しました。')
  await expect(list.getByRole('listitem')).toHaveCount(2)
  await expect(meals).toContainText('2 件')
  expect(await food.list('meals')).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        content: 'うどん',
        amount: 600,
        recordedOn: thisDay(),
      }),
    ]),
  )

  // Deleted from here too, asked first.
  await list.getByRole('button', { name: 'パンを削除' }).click()
  const ask = page.getByRole('dialog', { name: '「パン」を削除しますか？' })
  await ask.getByRole('button', { name: '閉じる' }).click()
  await expect(list.getByRole('listitem')).toHaveCount(2)
  await list.getByRole('button', { name: 'パンを削除' }).click()
  await ask.getByRole('button', { name: '削除する' }).click()
  await expect(ask).toHaveCount(0)
  await expect(meals.getByRole('status')).toHaveText('削除しました。')
  await expect(list.getByRole('listitem')).toHaveText([/うどん600円$/])
  expect((await food.list('meals')).map((meal) => meal.content)).not.toContain(
    'パン',
  )

  // 掃除: each chore checked; the line is done once both are.
  const cleaning = step('掃除')
  await expect(cleaning).toContainText('0 / 2')
  const progress = page.getByTestId('life-progress')
  const before = await progress.textContent()
  await cleaning.locator('label', { hasText: '掃除機をかける' }).click()
  await expect(cleaning).toContainText('1 / 2')
  await cleaning.locator('label', { hasText: 'ゴミを出す' }).click()
  await expect(cleaning.getByTestId('step-state').first()).toContainText('済み')
  await expect(progress).not.toHaveText(before ?? '')
  await expect
    .poll(async () => {
      const days = await sleep.cleaning.days()
      return Object.keys(days.find((d) => d.day === thisDay())?.done ?? {})
    })
    .toEqual(expect.arrayContaining(['vacuum', 'trash']))
})

test('食事 shows all of the day, past the first page of records', async ({
  page,
  owner,
}) => {
  const food = await Food.of(owner)
  await food.add('meals', {
    content: '昨日の夕食',
    amount: 500,
    recordedOn: '2026-01-01',
  })
  for (let n = 1; n <= 52; n += 1)
    await food.add('meals', {
      content: `間食${n}`,
      amount: n,
      recordedOn: thisDay(),
    })
  await page.setViewportSize({ width: 1440, height: 900 })
  await owner.enter(page, '/life')
  const meals = page
    .getByRole('list', { name: '今日の生活' })
    .getByRole('listitem', { name: '食事', exact: true })
  await expect(
    meals.getByRole('list', { name: '今日の食事' }).getByRole('listitem'),
  ).toHaveCount(52, { timeout: 15_000 })
  await expect(meals).toContainText('52 件')
  await expect(meals).not.toContainText('昨日の夕食')
})
