import { expect, test } from './support/fixtures'
import { Food } from './support/food'

// ガム (docs/new-ui.md): on the home's right column and on 生活, each piece
// a snack among the meal records, chewed on a ring of 30 minutes.

const minutes = (n: number) => n * 60_000

test('ガム: a press records a snack, and the time runs over two laps', async ({
  page,
  owner,
}) => {
  const food = await Food.of(owner)
  // Not near 5 in the morning: over it the gum would be the day before's.
  const start = new Date()
  start.setHours(10, 0, 0, 0)
  await page.clock.install({ time: start })
  await page.setViewportSize({ width: 1440, height: 900 })
  await owner.enter(page, '/')
  const card = page
    .getByTestId('new-right')
    .getByRole('region', { name: 'ガム' })
  const chew = card.getByRole('button', { name: 'ガムを噛む' })
  const end = card.getByRole('button', { name: '噛み終わった' })
  await expect(card).toContainText('今日 0個')
  await expect(end).toHaveCount(0)
  const place = await chew.boundingBox()

  // A double tap is one piece.
  await chew.dblclick()
  await expect(card).toContainText('今日 1個')
  const timer = card.getByRole('timer', { name: '噛んでいる時間' })
  await expect(timer).toHaveText(/^0:/)
  expect(await chew.boundingBox()).toEqual(place)
  expect(await food.list('meals')).toEqual([
    expect.objectContaining({
      mealKind: 'snack',
      amount: 0,
      gum: { pieces: [{ startedAt: expect.any(Number) }] },
      items: [expect.objectContaining({ name: 'ガム', quantity: 1 })],
    }),
  ])

  await page.clock.fastForward(minutes(20))
  await expect(timer).toHaveText(/^20:/)
  await expect(card.getByText('2周目')).toHaveCount(0)
  await page.clock.fastForward(minutes(15))
  await expect(timer).toHaveText(/^35:/)
  await expect(card.getByText('2周目')).toBeVisible()
  await end.click()
  await expect(timer).toHaveCount(0)
  await expect(end).toHaveCount(0)
  await expect(card).toContainText('今日 1個')
  const [ended] = await food.list('meals')
  const [piece] = ended.gum!.pieces!
  expect(Math.floor((piece.endedAt! - piece.startedAt) / minutes(1))).toBe(35)

  // Another soon after goes on with it: one snack, with its times.
  await page.clock.fastForward(minutes(10))
  await chew.click()
  await expect(card).toContainText('今日 2個')
  await page.clock.fastForward(minutes(15))
  await end.click()
  await expect(timer).toHaveCount(0)
  expect(await food.list('meals')).toHaveLength(1)
  await page.goto('/life/meals')
  await expect(page.getByRole('listitem', { name: 'ガム 2個' })).toContainText(
    /10:00〜11:0\d（噛んだ時間 50分）/,
  )
})

test('ガム on 生活: goes on after a reload, and is among the meals', async ({
  page,
  owner,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await owner.enter(page, '/life')
  const row = page.getByRole('listitem', { name: 'ガム', exact: true })
  const meals = page.getByRole('list', { name: '今日の食事' })
  const chew = row.getByRole('button', { name: 'ガムを噛む' })
  await chew.click()
  await expect(row.getByRole('timer')).toBeVisible()
  await expect(meals.getByText('ガム 1個')).toHaveCount(1)
  await expect(meals).toContainText('間食')

  // The next one, while chewing: the one before ends with it.
  await chew.click()
  await expect(row).toContainText('今日 2個')
  await page.reload()
  await expect(row.getByRole('timer')).toBeVisible()
  const today = row.getByRole('list', { name: '今日のガム' })
  await expect(today.getByRole('listitem')).toHaveText([
    /から1分$/,
    /から噛んでいます$/,
  ])

  await expect(meals.getByText('ガム 2個')).toHaveCount(1)
  await expect(meals).toContainText(/〜（噛んでいます）/)

  // Deleted among the meals, it is gone here too.
  await meals.getByRole('button', { name: 'ガム 2個を削除' }).click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: '削除する' })
    .click()
  await expect(row).toContainText('今日 0個')
})
