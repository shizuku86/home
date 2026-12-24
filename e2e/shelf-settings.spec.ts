import { expect, test } from './support/fixtures'
import { isbn } from './support/isbn'

// How each account shows its shelf to others, set on 本棚の見せ方 against
// the real API and seen as followers see it (/people/me).

const book = (index: number, rating: number | null) => ({
  isbn: isbn(`978400001${String(index).padStart(3, '0')}`),
  title: `見せる本 ${index}`,
  authors: [{ name: '著者', role: '著者' }],
  copies: [{ quantity: 1, acquisitionCondition: 'new' }],
  readingStatus: rating === null ? 'unread' : 'finished',
  rating,
  genres: ['manga'],
  visibility: 'public',
})

test('an account shows only its rated books, opened as it chose', async ({
  page,
  owner,
  library,
}) => {
  await library.addAll([book(1, 4), book(2, null)])
  await owner.enter(page, '/old/people/me')
  const list = page.getByRole('main')
  await expect(list.getByText('見せる本 1', { exact: true })).toBeVisible({
    timeout: 20_000,
  })
  await expect(list.getByText('見せる本 2', { exact: true })).toBeVisible()
  // Opened as the viewer's own defaults until the owner chooses.
  await expect(page.getByRole('radio', { name: '書影' })).toBeChecked()

  await page.goto('/old/settings/shelf')
  const section = page.getByRole('region').first()
  const ratedOnly = section.getByRole('switch', {
    name: '評価した本だけ見せる',
  })
  await expect(ratedOnly).not.toBeChecked()
  await ratedOnly.click()
  await expect(section.getByRole('status')).toContainText('保存しました。')
  await expect(ratedOnly).toBeChecked()

  const choose = section.getByRole('checkbox', {
    name: '本を開いたときの並び順・まとめ方・表示を決める',
  })
  const bookView = section.getByRole('group', { name: '本の見え方' })
  await expect(bookView).toBeHidden()
  await choose.click()
  await expect(bookView).toBeVisible()
  // Sorts by what only the owner has are not offered.
  await expect(
    bookView.getByLabel('並び順').locator('option[value="updated"]'),
  ).toHaveCount(0)
  await bookView.getByRole('radio', { name: '表', exact: true }).click()
  await expect(
    bookView.getByRole('radio', { name: '表', exact: true }),
  ).toBeChecked()
  await expect(section.getByRole('status')).toContainText('保存しました。')

  // Kept with the account.
  await page.reload()
  await expect(
    page.getByRole('region').first().getByRole('switch', {
      name: '評価した本だけ見せる',
    }),
  ).toBeChecked()

  await page.goto('/old/people/me')
  await expect(list.getByText('見せる本 1', { exact: true })).toBeVisible({
    timeout: 20_000,
  })
  await expect(list.getByText('見せる本 2', { exact: true })).toHaveCount(0)
  await expect(
    page.getByRole('radio', { name: '表', exact: true }),
  ).toBeChecked()
})
