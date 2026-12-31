import { expect, test } from './support/fixtures'
import { Sleep } from './support/sleep'

// 散歩 (docs/new-ui.md): set out and come back on the home or 生活, and
// every walk on its own page.

const minutes = (n: number) => n * 60_000

test('散歩: out from the home, over the laps, and back on 生活', async ({
  page,
  owner,
}) => {
  const { walks } = await Sleep.of(owner)
  await page.clock.install({ time: new Date(2026, 11, 29, 10) })
  await page.setViewportSize({ width: 1440, height: 900 })
  await owner.enter(page, '/')
  const card = page
    .getByTestId('new-right')
    .getByRole('region', { name: '散歩' })
  const start = card.getByRole('button', { name: '散歩に出る' })
  await expect(card).toContainText('今日 0分')
  await start.dblclick()
  const timer = card.getByRole('timer', { name: '歩いている時間' })
  await expect(timer).toHaveText(/^0:/)
  await expect(start).toBeDisabled()
  await expect(card.getByRole('button', { name: '帰ってきた' })).toBeEnabled()
  expect(await walks.list()).toHaveLength(1)
  await page.clock.fastForward(minutes(75))
  await expect(timer).toHaveText(/^1:15:/)
  await expect(card.getByText('3周目')).toBeVisible()

  // Another page: the same walk goes on.
  await page.getByRole('link', { name: '生活', exact: true }).first().click()
  const row = page.getByRole('listitem', { name: '散歩', exact: true })
  await expect(row.getByRole('timer')).toHaveText(/^1:15:/)
  await row.getByRole('button', { name: '帰ってきた' }).click()
  await expect(row.getByRole('timer')).toHaveCount(0)
  await expect(row).toContainText('今日 1時間15分')
  await expect(
    row.getByRole('list', { name: '今日の散歩' }).getByRole('listitem'),
  ).toContainText('10:00〜11:15')
  await expect(row.getByRole('button', { name: '散歩に出る' })).toBeEnabled()
})

test('散歩: its page adds, corrects and deletes', async ({ page, owner }) => {
  const { walks } = await Sleep.of(owner)
  // Come back from a day ago, and never said.
  const day = new Date(Date.now() - minutes(24 * 60))
  day.setHours(12, 0, 0, 0)
  await walks.save({ startedAt: day.getTime(), endedAt: null })
  await page.setViewportSize({ width: 390, height: 844 })
  await owner.enter(page, '/life')
  await page
    .getByRole('navigation', { name: '記録' })
    .getByRole('link', { name: /散歩/ })
    .click()
  await expect(page).toHaveURL(/\/life\/walk$/)
  const list = page.getByRole('list', { name: '散歩の一覧' })
  await expect(list).toContainText('帰宅が未記録')
  await expect(page.getByRole('button', { name: '散歩に出る' })).toBeEnabled()

  await list.getByRole('button', { name: /を直す$/ }).click()
  const edit = page.getByRole('dialog', { name: '散歩を直す' })
  await expect(edit.getByLabel('出発', { exact: true })).toHaveValue('12:00')
  await edit.getByLabel('帰宅').fill('12:00')
  await edit.getByRole('button', { name: '保存する' }).click()
  await expect(edit.getByRole('alert')).toHaveText(
    '帰宅は出発より後の時刻にしてください。',
  )
  await edit.getByLabel('帰宅').fill('12:40')
  await edit.getByRole('button', { name: '保存する' }).click()
  await expect(edit).toHaveCount(0)
  await expect(list).toContainText('12:00〜12:40')
  const sum = page.getByRole('region', { name: 'まとめ' })
  await expect(sum).toContainText('40分')

  await page.getByRole('button', { name: '散歩を追加' }).click()
  const add = page.getByRole('dialog', { name: '散歩を追加' })
  const date = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`
  await add.getByLabel('出発の日').fill(date)
  await add.getByLabel('出発', { exact: true }).fill('09:00')
  await add.getByRole('button', { name: '保存する' }).click()
  await expect(add.getByRole('alert')).toHaveText(
    '帰宅の時刻を入れてください。',
  )
  await add.getByLabel('帰宅').fill('09:30')
  await add.getByRole('button', { name: '保存する' }).click()
  await expect(add).toHaveCount(0)
  await expect(sum).toContainText('1時間10分')
  await expect(sum).toContainText('2回')

  await list.getByRole('button', { name: /09:00〜09:30 の散歩を削除$/ }).click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: '削除する' })
    .click()
  await expect(sum).toContainText('1回')
  expect(await walks.list()).toHaveLength(1)
})
