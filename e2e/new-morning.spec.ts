import type { Page } from '@playwright/test'

import { morningPreset } from '../apps/web/src/lib/routine/morning-preset'
import { expect, test } from './support/fixtures'

// The covered day (docs/morning.md, docs/evening.md), against the real API:
// the evening's two hours, the night's screen, and おはよう with nine
// screens over the whole phone, each taking its time. YouTube is never reached: the player is answered here.

/** The iOS app's web view bridge, played in the page: what it was told. */
async function installIos(page: Page) {
  await page.addInitScript(() => {
    const posted: unknown[] = []
    Object.assign(window, {
      iosPosted: posted,
      webkit: {
        messageHandlers: {
          home: {
            postMessage: (body: unknown) => {
              posted.push(structuredClone(body))
              return Promise.resolve({})
            },
          },
        },
      },
    })
  })
  return () =>
    page.evaluate(
      () =>
        (
          window as unknown as {
            iosPosted: {
              command: string
              args: {
                state: {
                  until: number | null
                  evening: boolean
                  from: number | null
                }
              }
            }[]
          }
        ).iosPosted
          .filter((p) => p.command === 'morning_changed')
          .at(-1)?.args.state,
    )
}

/** A time in Japan, where the evening's hours are. */
const at = (day: number, clock: string) =>
  new Date(`2026-12-${day}T${clock}:00+09:00`)
const morning = at(29, '06:30')

test.use({ timezoneId: 'Asia/Tokyo', dayCovers: true })

test.beforeEach(async ({ page }) => {
  await page.route('https://www.youtube-nocookie.com/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<p>player</p>' }),
  )
})

test('in the iOS app, from the evening’s hours through the night to the morning', async ({
  page,
  owner,
  sleep,
}) => {
  test.setTimeout(90_000)
  await sleep.add({
    sleptAt: at(27, '23:00').toISOString(),
    wokeAt: at(28, '07:00').toISOString(),
  })
  await page.clock.install({ time: at(28, '21:59') })
  await page.setViewportSize({ width: 390, height: 844 })
  const told = await installIos(page)
  await owner.enter(page, '/life')
  await expect(page.getByRole('list', { name: '今日の生活' })).toBeVisible()
  const cover = page.getByTestId('routine-cover')
  await expect(cover).toHaveCount(0)
  await expect
    .poll(told)
    .toMatchObject({ until: null, from: at(29, '05:00').getTime() })

  // 22:00: the lights, checked before it can be ended; Esc does nothing.
  await page.clock.runFor(81_000)
  await expect(cover).toContainText('部屋の明るさを下げる')
  await expect
    .poll(told)
    .toMatchObject({ until: at(29, '05:00').getTime(), evening: true })
  await page.keyboard.press('Escape')
  const forward = cover.getByRole('button', { name: '次へ' })
  await expect(forward).toBeDisabled()
  await cover.locator('label', { hasText: '部屋の明るさを下げる' }).click()
  await forward.click()
  const evening = [
    '歯を磨く',
    '明日の朝の米をとぐ',
    '朝8時に炊けるように予約する',
    'ストレッチをする',
    '目覚ましをセットする',
  ]
  for (const [i, label] of evening.entries()) {
    await expect(cover.getByTestId('routine-count')).toHaveText(`${i + 2} / 6`)
    const last = i === evening.length - 1
    const go = cover.getByRole('button', { name: last ? '終わる' : '次へ' })
    await expect(go).toBeDisabled()
    // The clock's own app is needed for the last.
    if (last) await expect.poll(told).toMatchObject({ until: null })
    if (last) await page.screenshot({ path: 'test-results/evening-alarm.png' })
    await cover.locator('label', { hasText: label }).click()
    await go.click()
  }
  await expect(cover).toHaveCount(0)
  await expect.poll(told).toMatchObject({ until: null, evening: false })
  await page.reload()
  await expect(page.getByRole('list', { name: '今日の生活' })).toBeVisible()
  await expect(cover).toHaveCount(0)

  // 23:00: おやすみ, and from then on the night's screen alone.
  await page.clock.setSystemTime(at(28, '23:00'))
  await page.clock.runFor(21_000)
  await expect(
    cover.getByRole('heading', { name: '寝る時間です' }),
  ).toBeVisible()
  await cover.getByRole('button', { name: 'おやすみ' }).click()
  await expect(
    cover.getByRole('heading', { name: 'おやすみなさい' }),
  ).toBeVisible()
  await expect(cover).toContainText('23:00 に眠り始めました。')
  await expect(cover.getByRole('button')).toHaveCount(1)
  expect((await sleep.list())[0]).toMatchObject({
    sleptAt: expect.any(String),
    wokeAt: null,
  })
  await page.goto('/settings/life')
  await expect(
    cover.getByRole('heading', { name: 'おやすみなさい' }),
  ).toBeVisible()

  // おはよう begins the morning's screens.
  await page.clock.setSystemTime(morning)
  await page.clock.runFor(2000)
  await expect(cover.getByTestId('cover-clock')).toHaveText('06:30')
  await cover.getByRole('button', { name: 'おはよう' }).click()

  const count = cover.getByTestId('routine-count')
  const next = cover.getByRole('button', { name: '次へ' })
  await expect(count).toHaveText('1 / 9')
  const nights = await sleep.list()
  expect(nights).toHaveLength(2)
  expect(nights[0]).toMatchObject({ wokeAt: expect.any(String) })
  await expect
    .poll(async () => (await told())?.until)
    .toBeGreaterThan(morning.getTime())
  const check = async (name: string) => {
    await cover.locator('label', { hasText: name }).click()
    await expect(cover.getByRole('checkbox', { name })).toBeChecked()
    await expect(cover.getByRole('checkbox', { name })).toBeEnabled()
  }
  // Both done at once: still 15 seconds before the next.
  await check('水を飲む')
  await check('トイレを済ませる')
  await expect(cover.getByTestId('morning-left')).toContainText('あと')
  await expect(next).toBeDisabled()
  await page.clock.runFor(15_000)
  await expect(next).toBeEnabled()
  await next.click()
  await expect(count).toHaveText('2 / 9')

  // Time alone is not enough.
  await page.clock.runFor(31_000)
  await expect(cover.getByTestId('morning-left')).toHaveText(
    '終わったものにチェックを入れてください。',
  )
  await expect(next).toBeDisabled()
  await check('カーテンを開ける')
  await expect(next).toBeDisabled()
  await check('布団を整える')
  await next.click()

  // The exercise: closed and opened again, it goes on where it was.
  await expect(count).toHaveText('3 / 9')
  await expect(cover.locator('iframe')).toHaveAttribute(
    'src',
    /\/embed\/_YZZfaMGEOU\?/,
  )
  await check('ラジオ体操第一')
  await page.clock.runFor(100_000)
  await expect(next).toBeDisabled()
  await page.goto('/library')
  await expect(count).toHaveText('3 / 9')
  await expect(
    cover.getByRole('checkbox', { name: 'ラジオ体操第一' }),
  ).toBeChecked()
  await expect(next).toBeDisabled()
  await page.clock.runFor(82_000)
  await next.click()

  await expect(count).toHaveText('4 / 9')
  for (const [n, names, seconds] of [
    [5, ['ラジオ体操第二'], 181],
    [6, ['ひげをそる'], 61],
    [7, ['洗顔して保湿する'], 121],
    [8, ['ドライヤーで髪を乾かす'], 61],
  ] as const) {
    for (const name of names) await check(name)
    await page.clock.runFor((seconds - 5) * 1000)
    await expect(next).toBeDisabled()
    await page.clock.runFor(6000)
    await next.click()
    await expect(count).toHaveText(`${n} / 9`)
  }
  // The weight goes to the weight records.
  await check('服を脱ぐ')
  await check('タオルとパジャマを洗濯機に入れて回す')
  await check('お風呂場の扉を開ける')
  await page.clock.runFor(16_000)
  await expect(next).toBeDisabled()
  await cover.getByLabel('体重（kg）').fill('62.4')
  await cover.getByRole('button', { name: '記録する' }).click()
  await expect(cover).toContainText('62.40 kg と記録しています。')
  await next.click()
  expect(await sleep.weights.list()).toEqual([
    expect.objectContaining({ day: '2026-12-29', kg: 62.4 }),
  ])
  await expect(count).toHaveText('9 / 9')
  await check('服を着る')
  await page.clock.runFor(16_000)
  await cover.getByRole('button', { name: '終わる' }).click()
  await expect(cover).toHaveCount(0)
  // The app frees the phone until the next morning.
  await expect
    .poll(told)
    .toMatchObject({ until: null, from: at(30, '05:00').getTime() })
  await page.reload()
  await expect(
    page.getByRole('heading', { name: '蔵書' }).first(),
  ).toBeVisible()
  await page.clock.runFor(21_000)
  await expect(cover).toHaveCount(0)
})

for (const [name, width, covered] of [
  ['a phone’s browser', 390, true],
  ['a computer’s browser', 1440, false],
] as const)
  test(`the morning in ${name}`, async ({ page, owner }) => {
    await page.clock.install({ time: morning })
    await page.setViewportSize({ width, height: 844 })
    await page.goto('/life')
    if (!covered) await owner.unlock(page)
    else
      await expect(async () => {
        await owner.unlock(page)
      }).toPass()
    const cover = page.getByTestId('routine-cover')
    if (covered) {
      await expect(cover).toBeVisible()
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width)
    } else {
      await expect(page.getByRole('list', { name: '今日の生活' })).toBeVisible()
      await page.clock.runFor(21_000)
      await expect(cover).toHaveCount(0)
    }
  })

test('the evening is begun early, left, and ended with おやすみ', async ({
  page,
  owner,
  sleep,
}) => {
  await sleep.add({
    sleptAt: at(27, '23:00').toISOString(),
    wokeAt: at(28, '07:00').toISOString(),
  })
  await page.clock.install({ time: at(28, '17:50') })
  await page.setViewportSize({ width: 390, height: 844 })
  const told = await installIos(page)
  await owner.enter(page, '/life')
  const row = page.getByRole('listitem', { name: '夜のルーティン' })
  await expect(row).toContainText('18時から始められます。')
  await page.clock.setSystemTime(at(28, '19:30'))
  await page.clock.runFor(61_000)
  await row.getByRole('button', { name: '夜のルーティンを始める' }).click()
  const cover = page.getByTestId('routine-cover')
  const step = async (label: string, button = '次へ') => {
    await cover.locator('label', { hasText: label }).click()
    await cover.getByRole('button', { name: button }).click()
  }
  await step('部屋の明るさを下げる')
  await expect(cover.getByTestId('routine-count')).toHaveText('2 / 6')
  await page.screenshot({ path: 'test-results/early-check.png' })
  // Before its hour it holds nothing, and can be left.
  expect(await told()).toMatchObject({ until: null, free: null })
  await cover.getByRole('button', { name: 'あとにする' }).click()
  await expect(cover).toHaveCount(0)
  await expect(row).toContainText('1 / 6')
  await row.scrollIntoViewIfNeeded()
  await page.screenshot({ path: 'test-results/early-row.png' })
  await row.getByRole('button').click()
  await step('歯を磨く')
  await step('明日の朝の米をとぐ')
  await step('朝8時に炊けるように予約する')
  await step('ストレッチをする')
  await step('目覚ましをセットする', '終わる')
  const bed = cover.getByRole('heading', { name: '寝る時間です' })
  await expect(bed).toBeVisible()
  await page.screenshot({ path: 'test-results/early-bed.png' })
  // 22:00 holds nothing any more; 23:00 does, and cannot be left.
  await expect
    .poll(told)
    .toMatchObject({ until: null, free: at(28, '22:59').getTime() })
  await cover.getByRole('button', { name: 'あとにする' }).click()
  await page.clock.setSystemTime(at(28, '22:10'))
  await page.clock.runFor(61_000)
  await expect(cover).toHaveCount(0)
  await page.clock.setSystemTime(at(28, '23:00'))
  await page.clock.runFor(21_000)
  await expect(bed).toBeVisible()
  await expect(cover.getByRole('button')).toHaveCount(1)
  await cover.getByRole('button', { name: 'おやすみ' }).click()
  await expect(
    cover.getByRole('heading', { name: 'おやすみなさい' }),
  ).toBeVisible()
})

test('おやすみ on a computer: only the night’s screen until おはよう', async ({
  page,
  owner,
  sleep,
}) => {
  await sleep.add({ sleptAt: at(28, '23:10').toISOString() })
  await page.clock.install({ time: at(29, '00:30') })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  await owner.unlock(page)
  const cover = page.getByTestId('routine-cover')
  await expect(cover).toContainText('23:10 に眠り始めました。')
  await cover.getByRole('button', { name: 'おはよう' }).click()
  await expect(cover).toHaveCount(0)
  expect(await sleep.list()).toEqual([
    expect.objectContaining({ wokeAt: expect.any(String) }),
  ])
})

test('the screens and their seconds are changed in 設定', async ({
  page,
  owner,
  sleep,
}) => {
  await sleep.routine.savePlan({
    steps: morningPreset(),
    coverFrom: '2099-01-01',
  })
  await page.setViewportSize({ width: 1440, height: 900 })
  await owner.enter(page, '/settings/life')
  const steps = page.getByRole('region', { name: '朝の手順' })
  const row = (n: number) =>
    steps.getByRole('listitem', { name: `${n}番目の手順`, exact: true })
  const joined = '前の手順と同じ画面に出す'
  const seconds = 'この画面にかける最低の秒数'
  // おはよう has no screen of its own here, and the first joins nothing.
  await expect(row(1).getByLabel(seconds)).toHaveCount(0)
  await expect(row(2).getByLabel(joined)).toHaveCount(0)
  await expect(row(2).getByLabel(seconds)).toHaveValue('15')
  await expect(row(3).getByLabel(joined)).toBeChecked()
  await row(3).getByLabel(joined).uncheck()
  await row(3).getByLabel(seconds).fill('1.5')
  await steps.getByRole('button', { name: '保存する' }).click()
  await expect(steps.getByRole('alert').first()).toContainText(
    '3番目の手順の秒数は',
  )
  await row(3).getByLabel(seconds).fill('20')
  await steps.getByRole('button', { name: '保存する' }).click()
  await expect(steps.getByText('手順を保存しました。')).toBeVisible()
  const plan = await sleep.routine.plan()
  expect(plan.coverFrom).toBe('2099-01-01')
  expect(plan.steps[2]).toEqual({
    id: 'toilet',
    kind: 'check',
    label: 'トイレを済ませる',
    seconds: 20,
  })
})
