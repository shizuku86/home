import { installIos } from './support/fake-ios'
import type { HandedControl } from './support/fake-ios'
import { expect, test } from './support/fixtures'
import type { Owner } from './support/owner'
import { Food } from './support/food'
import { Sleep } from './support/sleep'

// 読書 (docs/reading.md): timed as 散歩 is, with the devices held (制御)
// until it ends.

const minutes = (n: number) => n * 60_000

const control = async (owner: Owner, set?: boolean) => {
  const response = await owner.expect(
    set === undefined
      ? owner.api('/control')
      : owner.api('/control', 'PUT', { controlled: set }),
  )
  return (await response.json()) as HandedControl
}
const controlled = async (owner: Owner) => (await control(owner)).controlled

test('読書: from the home, the devices are held until 読み終わった', async ({
  page,
  owner,
}) => {
  const { readings } = await Sleep.of(owner)
  await page.clock.install({ time: new Date(2026, 11, 29, 10) })
  await page.setViewportSize({ width: 1440, height: 900 })
  await owner.enter(page, '/')
  const card = page
    .getByTestId('new-right')
    .getByRole('region', { name: '読書' })
  await expect(card).toContainText('ほかのアプリを使えなくします')
  await card.getByRole('button', { name: '本を読む' }).dblclick()
  await expect(
    card.getByRole('timer', { name: '読んでいる時間' }),
  ).toBeVisible()
  await expect.poll(() => controlled(owner)).toBe(true)
  expect(await readings.list()).toHaveLength(1)
  // A browser is not covered: ended here.
  await page.clock.fastForward(minutes(40))
  await card.getByRole('button', { name: '読み終わった' }).click()
  await expect(card.getByRole('timer')).toHaveCount(0)
  await expect(card).toContainText('今日 40分')
  await expect.poll(() => controlled(owner)).toBe(false)
})

test('読書: a hold made by hand stays, and one freed lets it go on', async ({
  page,
  owner,
}) => {
  const { readings } = await Sleep.of(owner)
  await control(owner, true)
  await page.setViewportSize({ width: 390, height: 844 })
  await owner.enter(page, '/life/reading')
  const start = page.getByRole('button', { name: '本を読む' })
  const end = page.getByRole('button', { name: '読み終わった' })
  await start.click()
  await end.click()
  await expect(start).toBeEnabled()
  expect((await readings.list())[0].hold).toBeUndefined()
  expect(await controlled(owner)).toBe(true)

  // 解除する elsewhere: the reading goes on, and its end changes nothing.
  await control(owner, false)
  await start.click()
  await expect(end).toBeEnabled()
  expect(await controlled(owner)).toBe(true)
  await control(owner, false)
  await control(owner, true)
  await expect(page.getByRole('timer')).toBeVisible()
  await end.click()
  await expect(start).toBeEnabled()
  expect(await controlled(owner)).toBe(true)

  // Deleted while it goes on: its hold is freed.
  await control(owner, false)
  await start.click()
  await expect(end).toBeEnabled()
  const list = page.getByRole('list', { name: '読書の一覧' })
  await list.getByRole('button', { name: /読んでいます の読書を削除$/ }).click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: '削除する' })
    .click()
  await expect(list.getByRole('listitem')).toHaveCount(2)
  await expect.poll(() => controlled(owner)).toBe(false)
})

test('読書: correcting one never ended does not free the next', async ({
  page,
  owner,
}) => {
  const { readings } = await Sleep.of(owner)
  await page.clock.install({ time: new Date(2026, 11, 29, 6) })
  await page.setViewportSize({ width: 390, height: 844 })
  await owner.enter(page, '/life/reading')
  const start = page.getByRole('button', { name: '本を読む' })
  const end = page.getByRole('button', { name: '読み終わった' })
  await start.click()
  await expect(end).toBeEnabled()
  await page.clock.fastForward(minutes(13 * 60))
  await expect(start).toBeEnabled()
  await start.click()
  await expect(end).toBeEnabled()
  const [next, forgotten] = await readings.list()
  expect(next.hold).toBeGreaterThan(forgotten.hold!)

  await page
    .getByRole('list', { name: '読書の一覧' })
    .getByRole('button', { name: /06:00.*の読書を削除$/ })
    .click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: '削除する' })
    .click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(await controlled(owner)).toBe(true)
  await end.click()
  await expect.poll(() => controlled(owner)).toBe(false)
})

test('読書 in the iOS app: a hold not freed is said, and freed by 解除する', async ({
  page,
  owner,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await installIos(page)
  await owner.enter(page, '/life/reading')
  await page.getByRole('button', { name: '本を読む' }).click()
  const cover = page.getByTestId('app-control-cover')
  const end = cover.getByRole('button', { name: '読み終わった' })
  await expect(end).toBeEnabled()
  await page.route('**/api/v1/control', (route) =>
    route.request().method() === 'PUT' ? route.abort() : route.fallback(),
  )
  await end.click()
  await expect(cover.getByRole('alert')).toContainText('解除できませんでした。')
  await page.unroute('**/api/v1/control')
  await cover.getByRole('button', { name: '解除する' }).click()
  await expect(cover).toHaveCount(0)
})

test('読書 in the iOS app: covered by it, ended from the cover', async ({
  page,
  owner,
}) => {
  const food = await Food.of(owner)
  const { readings } = await Sleep.of(owner)
  await page.setViewportSize({ width: 390, height: 844 })
  const handed = await installIos(page)
  await owner.enter(page, '/life/reading')
  await page.getByRole('button', { name: '本を読む' }).click()
  const cover = page.getByTestId('app-control-cover')
  await expect(
    cover.getByRole('heading', { name: '本を読んでいます' }),
  ).toBeVisible()
  await expect(
    cover.getByRole('timer', { name: '読んでいる時間' }),
  ).toBeVisible()
  await expect(cover.getByRole('button', { name: '解除する' })).toHaveCount(0)
  await expect.poll(async () => (await handed()).at(-1)).toBe(true)

  // Gum is chewed meanwhile, the devices still held.
  const gum = cover.getByRole('region', { name: 'ガム' })
  await gum.getByRole('button', { name: 'ガムを噛む' }).click()
  await expect(gum).toContainText('今日 1個')
  await expect(gum.getByRole('timer')).toBeVisible()
  await gum.getByRole('button', { name: '噛み終わった' }).click()
  await expect(gum.getByRole('timer')).toHaveCount(0)
  expect(await food.list('meals')).toHaveLength(1)
  expect(await controlled(owner)).toBe(true)

  // The app opened again: still reading.
  await page.reload()
  await cover.getByRole('button', { name: '読み終わった' }).click()
  await expect(cover).toHaveCount(0)
  await expect.poll(async () => (await handed()).at(-1)).toBe(false)
  await expect(page.getByRole('button', { name: '本を読む' })).toBeEnabled()
  expect((await readings.list())[0].endedAt).not.toBeNull()

  // Begun on another device: covered here as reading too.
  const { changedAt } = await control(owner, true)
  await expect(cover.getByRole('heading', { level: 1 })).toHaveText(
    '制御しています',
    {
      timeout: 10_000,
    },
  )
  await readings.start(changedAt)
  await expect(cover.getByRole('heading', { level: 1 })).toHaveText(
    '本を読んでいます',
    {
      timeout: 10_000,
    },
  )
})
