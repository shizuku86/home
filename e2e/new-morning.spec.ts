import type { Page } from '@playwright/test'

import { morningPreset } from '../apps/web/src/lib/routine/morning-preset'
import { expect, test } from './support/fixtures'

// The covered morning (docs/morning.md), against the real API: begun from
// 生活, then おはよう and eight screens over the whole phone, each taking
// its time. YouTube is never reached: the player is answered here.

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
              args: { state: { until: number | null; from: number | null } }
            }[]
          }
        ).iosPosted
          .filter((p) => p.command === 'morning_changed')
          .at(-1)?.args.state,
    )
}

const evening = new Date(2026, 11, 28, 22, 0, 0)
const morning = new Date(2026, 11, 29, 6, 30, 0)

test.beforeEach(async ({ page }) => {
  await page.route('https://www.youtube-nocookie.com/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<p>player</p>' }),
  )
})

test('in the iOS app, a morning is begun from 生活 and goes a screen at a time', async ({
  page,
  owner,
  sleep,
}) => {
  test.setTimeout(90_000)
  await page.clock.install({ time: evening })
  await page.setViewportSize({ width: 390, height: 844 })
  const told = await installIos(page)
  await owner.enter(page, '/life')
  await page
    .getByRole('region', { name: '朝のルーティン' })
    .getByRole('button', { name: '内容を見る' })
    .click()
  const about = page.getByRole('dialog', { name: '朝のルーティン' })
  await expect(about.getByRole('listitem')).toHaveCount(8)
  // The window takes nothing for a moment after opening.
  await page.clock.runFor(500)
  await about.getByRole('button', { name: /から始める$/ }).click()
  await expect(about).toHaveCount(0)
  await expect(
    page.getByRole('region', { name: '朝のルーティン' }),
  ).toContainText('の朝、おはようから始まります。')
  expect(await sleep.routine.plan()).toEqual({
    steps: morningPreset(),
    coverFrom: '2026-12-29',
  })
  const cover = page.getByTestId('morning-cover')
  await expect(cover).toHaveCount(0)
  await expect
    .poll(told)
    .toMatchObject({ until: null, from: new Date(2026, 11, 29, 5).getTime() })

  // The app left open overnight: おはよう covers it, and Esc does nothing.
  await sleep.add({ sleptAt: new Date(2026, 11, 28, 23).toISOString() })
  await page.clock.setSystemTime(morning)
  await page.clock.runFor(21_000)
  await expect(cover.getByRole('heading', { name: '朝です' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(cover).toBeVisible()
  await expect
    .poll(async () => (await told())?.until)
    .toBeGreaterThan(morning.getTime())
  await cover.getByRole('button', { name: 'おはよう' }).click()

  const count = cover.getByTestId('morning-count')
  const next = cover.getByRole('button', { name: '次へ' })
  await expect(count).toHaveText('1 / 8')
  expect((await sleep.list())[0]).toMatchObject({
    sleptAt: new Date(2026, 11, 28, 23).toISOString(),
    wokeAt: expect.any(String),
  })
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
  await expect(count).toHaveText('2 / 8')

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
  await expect(count).toHaveText('3 / 8')
  await expect(cover.locator('iframe')).toHaveAttribute(
    'src',
    /\/embed\/_YZZfaMGEOU\?/,
  )
  await check('ラジオ体操第一')
  await page.clock.runFor(100_000)
  await expect(next).toBeDisabled()
  await page.goto('/library')
  await expect(count).toHaveText('3 / 8')
  await expect(
    cover.getByRole('checkbox', { name: 'ラジオ体操第一' }),
  ).toBeChecked()
  await expect(next).toBeDisabled()
  await page.clock.runFor(82_000)
  await next.click()

  await expect(count).toHaveText('4 / 8')
  for (const [n, names, seconds] of [
    [5, ['ラジオ体操第二'], 181],
    [6, ['ひげをそる'], 61],
    [7, ['洗顔して保湿する'], 121],
  ] as const) {
    for (const name of names) await check(name)
    await page.clock.runFor((seconds - 5) * 1000)
    await expect(next).toBeDisabled()
    await page.clock.runFor(6000)
    await next.click()
    await expect(count).toHaveText(`${n} / 8`)
  }
  // The weight goes to the weight records.
  await check('服を脱ぐ')
  await check('タオルとパジャマを洗濯機に入れて回す')
  await page.clock.runFor(16_000)
  await expect(next).toBeDisabled()
  await cover.getByLabel('体重（kg）').fill('62.4')
  await cover.getByRole('button', { name: '記録する' }).click()
  await expect(cover).toContainText('62.40 kg と記録しています。')
  await next.click()
  expect(await sleep.weights.list()).toEqual([
    expect.objectContaining({ day: '2026-12-29', kg: 62.4 }),
  ])
  await expect(count).toHaveText('8 / 8')
  await check('服を着る')
  await page.clock.runFor(16_000)
  await cover.getByRole('button', { name: '終わる' }).click()
  await expect(cover).toHaveCount(0)
  // The app frees the phone until the next morning.
  await expect
    .poll(told)
    .toMatchObject({ until: null, from: new Date(2026, 11, 30, 5).getTime() })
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
  test(`the morning in ${name}`, async ({ page, owner, sleep }) => {
    await sleep.routine.savePlan({
      steps: morningPreset(),
      coverFrom: '2026-12-29',
    })
    await page.clock.install({ time: morning })
    await page.setViewportSize({ width, height: 844 })
    await page.goto('/life')
    if (!covered) await owner.unlock(page)
    else
      await expect(async () => {
        await owner.unlock(page)
      }).toPass()
    const cover = page.getByTestId('morning-cover')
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

test('the screens and their seconds are changed in 設定, and it is stopped there', async ({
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
  const cover = steps.getByRole('checkbox', { name: /朝はスマホを覆う/ })
  await cover.uncheck()
  await expect(steps.getByText('朝に覆うのをやめました。')).toBeVisible()
  expect((await sleep.routine.plan()).coverFrom).toBeUndefined()
  await expect(row(2).getByLabel(seconds)).toHaveCount(0)
})
