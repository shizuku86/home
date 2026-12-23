import { expect, test } from './support/fixtures'

// 体重 in the new UI (試作), opened from 生活's right column, against the
// real API: encrypted with the owner's keys in the health records' space.

const localDay = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

test('体重: opened from 生活, recorded, shown over time, and deleted after asking', async ({
  page,
  owner,
  sleep,
}) => {
  const yesterday = new Date()
  yesterday.setDate(yesterday.getDate() - 1)
  await sleep.weights.record({ day: localDay(yesterday), kg: 62.4 })

  await page.setViewportSize({ width: 1440, height: 900 })
  await owner.enter(page, '/new/life')
  const records = page
    .getByTestId('new-right')
    .getByRole('navigation', { name: '記録' })
  await records.getByRole('link', { name: /体重/ }).click()
  await expect(page).toHaveURL(/\/new\/life\/weight$/)
  const main = page.getByRole('main')

  // Today's weight, recorded.
  const form = main.getByRole('region', { name: '記録する' })
  await form.getByLabel('体重（kg）').fill('61.85')
  await form.getByRole('button', { name: '記録する' }).click()
  await expect(form.getByText('61.85 kg を記録しました。')).toBeVisible()
  await expect(
    form.getByText('この日は 61.85 kg と記録しています。'),
  ).toBeVisible()

  // How it moved: the latest, and the change since yesterday.
  const trend = main.getByRole('region', { name: '移り変わり' })
  await expect(trend.getByText('61.85 kg', { exact: true })).toBeVisible()
  await expect(trend.getByText('−0.55 kg')).toBeVisible()
  await expect(
    trend.getByRole('img', { name: /体重の移り変わり/ }),
  ).toBeVisible()

  // Every record, newest first, each deleted after asking.
  const list = main.getByRole('list', { name: '記録の一覧' })
  await expect(list.getByRole('listitem')).toHaveCount(2)
  await list
    .getByRole('listitem')
    .first()
    .getByRole('button', { name: '削除' })
    .click()
  const asking = page.getByRole('dialog', { name: /の体重を削除しますか？$/ })
  await asking.getByRole('button', { name: '削除する' }).click()
  await expect(asking).toHaveCount(0)
  await expect(list.getByRole('listitem')).toHaveCount(1)
  expect(await sleep.weights.list()).toEqual([
    expect.objectContaining({ day: localDay(yesterday), kg: 62.4 }),
  ])

  // ← goes back to 生活.
  await page.getByRole('link', { name: '生活に戻る' }).click()
  await expect(page).toHaveURL(/\/new\/life$/)
})

test('a phone finds the records under the day', async ({ page, owner }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await owner.enter(page, '/new/life')
  await page
    .getByRole('main')
    .getByRole('navigation', { name: '記録' })
    .getByRole('link', { name: /体重/ })
    .click()
  await expect(page).toHaveURL(/\/new\/life\/weight$/)
})
