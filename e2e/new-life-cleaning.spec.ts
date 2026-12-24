import { expect, test } from './support/fixtures'

// 掃除 in the new UI: the chores of a day, checked there, and the last two
// weeks as a table, against the real API.

/** The date `daysAgo` days before this day (which starts at 05:00). */
function dayOf(daysAgo: number, now = new Date()) {
  const start = new Date(now)
  if (start.getHours() < 5) start.setDate(start.getDate() - 1)
  start.setDate(start.getDate() - daysAgo)
  return `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(start.getDate()).padStart(2, '0')}`
}

test('掃除 is opened from 生活 and a chore is checked today', async ({
  page,
  owner,
  sleep,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await owner.enter(page, '/new/life')
  await page
    .getByTestId('new-right')
    .getByRole('link', { name: /^掃除/ })
    .click()
  await expect(page).toHaveURL(/\/new\/life\/cleaning$/)
  const chores = (await sleep.cleaning.chores()).length
  await expect(page.getByTestId('cleaning-progress')).toHaveText(
    `0 / ${chores} 済み`,
  )
  const today = page.getByRole('list', { name: /の掃除$/ })
  await today.getByText('掃除機をかける').click()
  await expect(page.getByTestId('cleaning-progress')).toHaveText(
    `1 / ${chores} 済み`,
  )
  // The table's first row is today, with the time it was done.
  const table = page.getByRole('region', { name: 'この2週間' })
  const rows = table.getByRole('row')
  await expect(rows).toHaveCount(15)
  await expect(rows.nth(1)).toContainText(`1 / ${chores}`)
})

test('a day before is chosen from the table and checked there', async ({
  page,
  owner,
  sleep,
}) => {
  const [first] = await sleep.cleaning.chores()
  await sleep.cleaning.mark({ day: dayOf(2), choreId: first.id, done: true })
  await page.setViewportSize({ width: 390, height: 844 })
  await owner.enter(page, '/new/life/cleaning')
  const table = page.getByRole('region', { name: 'この2週間' })
  await expect(table.getByRole('row').nth(3)).toContainText('1 /')
  await table.getByRole('row').nth(2).getByRole('button').click()
  await expect(page.getByLabel('日付')).toHaveValue(dayOf(1))
  await page
    .getByRole('list', { name: /の掃除$/ })
    .getByText(first.label)
    .click()
  await expect(table.getByRole('row').nth(2)).toContainText('1 /')
  // Only the table scrolls sideways, not the page.
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390)
})
