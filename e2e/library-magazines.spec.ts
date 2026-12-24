import { expect, test } from './support/fixtures'
import { isbn } from './support/isbn'

// Magazines have a page of their own beside the books, against the real
// API: an issue registered on it is read back from the encrypted library.
// Its rules are tested in sealed-books.test.

test('books and magazines are two pages, switched by 種類', async ({
  page,
  owner,
  library,
}) => {
  await library.add({ isbn: isbn('978410101001'), title: '登録済みの本' })
  await owner.enter(page, '/old/library')
  const kinds = page.getByRole('navigation', { name: '蔵書の種類' })
  await expect(kinds.getByRole('link', { name: '本' })).toHaveAttribute(
    'aria-current',
    'page',
  )
  await expect(
    page.getByRole('heading', { name: '登録済みの本' }),
  ).toBeVisible()

  await kinds.getByRole('link', { name: '雑誌' }).click()
  await expect(page).toHaveURL(/\/old\/library\/magazines$/)
  await expect(
    page.getByRole('heading', { name: '雑誌', level: 1 }),
  ).toBeVisible()
  await expect(
    page
      .getByRole('navigation', { name: '蔵書の種類' })
      .getByRole('link', { name: '雑誌' }),
  ).toHaveAttribute('aria-current', 'page')
  // Books are not magazines.
  await expect(page.getByText('登録済みの本')).toHaveCount(0)

  // An issue is registered from its barcode (491…).
  const scan = page.getByLabel('雑誌のバーコードを読み取る')
  await scan.fill(isbn('491209970261'))
  await scan.press('Enter')
  await page.getByLabel('誌名').fill('月刊テスト')
  await page.getByRole('button', { name: '雑誌を登録' }).click()
  await expect(page.getByText(/月刊テスト .*を登録しました。/)).toBeVisible()
  const magazines = (await library.all()).filter((book) => book.magazine)
  expect(magazines).toHaveLength(1)
  expect(magazines[0].title).toContain('月刊テスト')
  expect(magazines[0].magazine).toMatchObject({ jan: isbn('491209970261') })

  await page
    .getByRole('navigation', { name: '蔵書の種類' })
    .getByRole('link', { name: '本' })
    .click()
  await expect(page).toHaveURL(/\/old\/library$/)
  await expect(page.getByText('月刊テスト')).toHaveCount(0)
})
