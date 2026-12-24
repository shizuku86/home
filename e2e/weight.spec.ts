import { expect, test } from './support/fixtures'
import { Owner } from './support/owner'
import { Sleep } from './support/sleep'

// The weight of each day, against the real API: encrypted with the
// owner's keys in the health records' space, and read back from them.

const localDay = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

test('a weight is recorded once a day, shown over time, and deleted after asking', async ({
  page,
  owner,
  sleep,
}) => {
  const today = new Date()
  const yesterday = new Date(today)
  yesterday.setDate(today.getDate() - 1)
  await sleep.weights.record({ day: localDay(yesterday), kg: 62.4 })

  // 健康 leads to the weight, opened with the password there.
  await page.goto('/old/health')
  await page.getByRole('main').getByRole('link', { name: /体重/ }).click()
  await expect(page).toHaveURL(/\/old\/health\/weight$/)
  await owner.unlock(page)
  await expect(
    page.getByRole('heading', { name: '体重', level: 1 }),
  ).toBeVisible()

  const form = page.getByRole('region', { name: '記録する' })
  await expect(form.getByLabel('日付')).toHaveValue(localDay(today))
  await form.getByLabel('体重（kg）').fill('61.864')
  await form.getByRole('button', { name: '記録する' }).click()
  await expect(page.getByText('61.86 kg を記録しました。')).toBeVisible()
  await expect(
    page.getByRole('img', { name: /体重の移り変わり/ }),
  ).toBeVisible()
  const list = page.getByRole('region', { name: '体重の記録' })
  await expect(list.getByRole('listitem')).toHaveCount(2)
  await expect(list.getByRole('listitem').first()).toContainText('−0.54 kg')

  // The same day again writes over it, and says so first.
  await form.getByLabel('日付').fill(localDay(yesterday))
  await expect(form).toContainText('この日は 62.40 kg と記録しています。')
  await form.getByLabel('体重（kg）').fill('62')
  await form.getByRole('button', { name: '記録する' }).click()
  await expect(page.getByText('62.00 kg を記録しました。')).toBeVisible()
  expect(await sleep.weights.list()).toEqual([
    expect.objectContaining({ day: localDay(today), kg: 61.86 }),
    expect.objectContaining({ day: localDay(yesterday), kg: 62 }),
  ])

  // Out of range: refused in the page.
  await form.getByLabel('体重（kg）').fill('0.5')
  await form.getByRole('button', { name: '記録する' }).click()
  await expect(form.getByRole('alert')).toContainText('1〜500 kg')

  await list
    .getByRole('button', { name: /の体重を削除/ })
    .first()
    .click()
  const dialog = page.getByRole('dialog', { name: /の体重を削除しますか？/ })
  await dialog.getByRole('button', { name: '削除する' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByText('削除しました。')).toBeVisible()
  await expect(list.getByRole('listitem')).toHaveCount(1)
  expect(await sleep.weights.list()).toEqual([
    expect.objectContaining({ day: localDay(yesterday) }),
  ])
})

test("another user signing in never sees the first user's weights", async ({
  page,
  owner,
  sleep,
}) => {
  await sleep.weights.record({ day: '2026-12-01', kg: 62.4 })
  await owner.enter(page, '/old/health/weight')
  const list = page.getByRole('region', { name: '体重の記録' })
  await expect(list).toContainText('62.40 kg')

  const other = await Owner.invited(owner.backend, owner, {
    email: 'other@example.invalid',
    name: 'Other',
  })
  // Not asked to record the night first, as the first user is not.
  await (await Sleep.of(other)).set({ prompt: false })
  other.signInBrowser()
  // The sign-in is checked again on refocus, at most every few seconds.
  await page.waitForTimeout(6_000)
  await page.evaluate(() =>
    document.dispatchEvent(new Event('visibilitychange')),
  )
  await expect(page.getByLabel('パスワード', { exact: true })).toBeVisible()
  await expect(page.getByText('62.40 kg')).toHaveCount(0)

  // Opened as the other user: their own (empty) records, read anew.
  await other.unlock(page)
  await expect(list).toContainText('記録はありません。')
  await expect(page.getByText('62.40 kg')).toHaveCount(0)
  const form = page.getByRole('region', { name: '記録する' })
  await form.getByLabel('日付').fill('2026-12-01')
  // Nothing of the first user's is said of the day.
  await expect(form).not.toContainText('この日は')
  await form.getByLabel('体重（kg）').fill('70')
  await form.getByRole('button', { name: '記録する' }).click()
  await expect(page.getByText('70.00 kg を記録しました。')).toBeVisible()
  await list.getByRole('button', { name: /の体重を削除/ }).click()
  await page
    .getByRole('dialog', { name: /の体重を削除しますか？/ })
    .getByRole('button', { name: '削除する' })
    .click()
  await expect(list).toContainText('記録はありません。')
  // The first user's weight is as it was.
  expect(await sleep.weights.list()).toEqual([
    expect.objectContaining({ day: '2026-12-01', kg: 62.4 }),
  ])
})
