import { expect, test } from './support/fixtures'
import { calendarOf } from './support/calendar'
import { Food } from './support/food'

// カレンダー: the week, the day and the list, and what was done as the
// records of 生活 say, against the real API. The page's clock is set to
// Saturday 26 December 2026, 09:00.

const at = (local: string) => new Date(local).toISOString()

for (const width of [390, 1440]) {
  test(`sleep and the other records are on the calendar in every view at ${width}px`, async ({
    page,
    owner,
    sleep,
  }, testInfo) => {
    await sleep.add({
      sleptAt: at('2026-12-24T23:30'),
      wokeAt: at('2026-12-25T07:10'),
    })
    await sleep.add({
      sleptAt: at('2026-12-25T13:00'),
      wokeAt: at('2026-12-25T13:40'),
      nap: true,
    })
    await sleep.weights.record({ day: '2026-12-25', kg: 62.4 })
    await (
      await Food.of(owner)
    ).add('meals', {
      content: 'カレー',
      amount: 800,
      recordedOn: '2026-12-25',
    })
    await (
      await calendarOf(owner)
    ).add('00000000-0000-4000-8000-000000000001', {
      title: '歯医者',
      allDay: false,
      start: '2026-12-25T13:20',
      end: '2026-12-25T14:20',
      location: '',
      memo: '',
      repeat: 'none',
      until: null,
    })
    await page.clock.install({ time: new Date('2026-12-26T09:00:00') })
    await page.setViewportSize({ width, height: 900 })
    await owner.enter(page, '/calendar')
    const shot = (name: string) =>
      page.screenshot({
        path: testInfo.outputPath(`${name}.png`),
        fullPage: true,
      })

    // The month: the hours slept at the foot of a day, and its lines.
    const friday = page.getByRole('radio', {
      name: '12月25日（金） 予定1件 記録4件',
    })
    await friday.click()
    await expect(friday.getByTestId('sleep-strip')).toHaveCount(1)
    const list = page.getByRole('list', {
      name: '12月25日（金）の予定と記録',
    })
    await expect(
      list.getByRole('button', { name: '睡眠の記録を開く' }),
    ).toContainText('12/24 23:30〜07:10')
    await expect(
      list.getByRole('button', { name: '睡眠の記録を開く' }),
    ).toContainText('7時間40分')
    await expect(
      list.getByRole('button', { name: '食事の記録を開く' }),
    ).toContainText('カレー')
    await shot('month')

    // The week: each night a block as long as it was, cut at midnight.
    const view = page.getByRole('radiogroup', { name: '表示' })
    await view.getByText('週', { exact: true }).click()
    await expect(
      page.getByRole('heading', { name: '2026年12月20日〜12月26日' }),
    ).toBeVisible()
    const thursday = page.getByRole('group', {
      name: '12月24日（木）',
      exact: true,
    })
    const day = page.getByRole('group', { name: '12月25日（金）', exact: true })
    const asleep = { name: /^睡眠の記録を開く/ }
    await expect(thursday.getByRole('button', asleep)).toHaveCount(1)
    const night = await day.getByRole('button', asleep).boundingBox()
    const column = await day.boundingBox()
    expect(night!.y - column!.y).toBeLessThan(2)
    // 7h10m of the 24.
    expect(night!.height / column!.height).toBeCloseTo(430 / 1440, 2)
    // What is at the same time stands side by side.
    const nap = await day.getByRole('button', { name: /^昼寝/ }).boundingBox()
    const dentist = await day
      .getByRole('button', { name: /^歯医者/ })
      .boundingBox()
    expect(dentist!.x).toBeGreaterThanOrEqual(nap!.x + nap!.width)
    // Nothing runs out of the page's width.
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0)
    await shot('week')

    // A day alone, from its heading.
    await page
      .getByRole('button', { name: '12月25日（金）を日の表示で開く' })
      .click()
    await expect(
      page.getByRole('heading', { name: '2026年12月25日（金）' }),
    ).toBeVisible()
    await expect(page.getByText('体重 62.40 kg')).toBeVisible()
    await shot('day')

    // An empty hour pressed: an event from then.
    await day.click({ position: { x: 20, y: 18.5 * 44 } })
    const form = page.getByRole('dialog', { name: '予定を追加' })
    await expect(form.getByLabel('開始日')).toHaveValue('2026-12-25')
    await expect(form.getByLabel('開始時刻')).toHaveValue('18:00')
    await expect(form.getByLabel('終了時刻')).toHaveValue('19:00')
    // A window takes no press just after it opens.
    await expect(async () => {
      await page.keyboard.press('Escape')
      await expect(form).toHaveCount(0, { timeout: 500 })
    }).toPass()

    // A kind left out, kept after the page is opened again.
    const kinds = page.getByRole('group', { name: '記録', exact: true })
    await kinds.getByText('昼寝').waitFor({ state: 'detached' })
    await kinds.getByText('食事').click()
    await expect(page.getByText('食事 カレー')).toHaveCount(0)
    await page.reload()
    await expect(page.getByText('体重 62.40 kg')).toBeVisible()
    await expect(
      kinds.getByRole('checkbox', { name: '食事' }),
    ).not.toBeChecked()

    // The list: the days with something on them.
    await view.getByText('一覧', { exact: true }).click()
    await expect(page.getByRole('heading', { level: 3 })).toHaveText([
      '12月24日（木）',
      '12月25日（金）',
    ])
    await shot('list')

    // A record opens, and leads to its own page; back finds the same view.
    await page
      .getByRole('region', { name: '12月25日（金）' })
      .getByRole('button', asleep)
      .click()
    const record = page.getByRole('dialog', { name: '睡眠' })
    await expect(record).toContainText('7時間40分')
    await expect(async () => {
      await record.getByRole('link', { name: '記録のページを開く' }).click()
      await expect(page).toHaveURL(/\/life\/sleep$/, { timeout: 500 })
    }).toPass()
    await page.goBack()
    await expect(page.getByRole('radio', { name: '一覧' })).toBeChecked()
    await expect(page.getByRole('heading', { level: 3 })).toHaveCount(2)
  })
}

test('a day full of things without a time does not cover its hours', async ({
  page,
  owner,
}) => {
  const food = await Food.of(owner)
  for (let i = 0; i < 12; i++)
    await food.add('meals', {
      content: `食事${i}`,
      amount: 0,
      recordedOn: '2026-12-25',
    })
  await page.setViewportSize({ width: 390, height: 600 })
  await owner.enter(page, '/calendar?view=week&day=2026-12-25')
  const meal = page.getByRole('button', { name: /^食事の記録を開く/ })
  await expect(meal).toHaveCount(12)
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  await expect(meal.last()).not.toBeInViewport()
  await expect(
    page.getByRole('button', { name: '12月25日（金）を日の表示で開く' }),
  ).toBeInViewport()
})

test('a sleep going on reaches the time now, until おはよう', async ({
  page,
  owner,
  sleep,
}) => {
  await sleep.add({ sleptAt: at('2026-12-26T02:00') })
  await page.clock.install({ time: new Date('2026-12-26T09:00:00') })
  await owner.enter(page, '/calendar?view=day')
  await expect(page.getByText('睡眠中（7時間00分）')).toBeVisible()
  await expect(page.getByTestId('now-line')).toBeVisible()
  await page.clock.fastForward('02:00:00')
  await expect(page.getByText('睡眠中（9時間00分）')).toBeVisible()
  // The night's screen covers the page meanwhile; おはよう there ends the
  // sleep here too.
  const cover = page.getByTestId('routine-cover')
  await cover.getByRole('button', { name: 'おはよう' }).click()
  await expect(cover).toHaveCount(0)
  await expect(page.getByText('9時間00分', { exact: true })).toBeVisible()
  await expect(page.getByText(/^睡眠中/)).toHaveCount(0)
})
