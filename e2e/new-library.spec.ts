import { encodeBookId } from '../apps/shared/book-url-id'
import { expect, test } from './support/fixtures'
import { isbn } from './support/isbn'

// The new library (試作): the books as covers in the wide middle, against
// the real API (the books are put in the owner's encrypted library first).

const book = (index: number) => ({
  isbn: isbn(`978400000${String(index).padStart(3, '0')}`),
  title: `本 ${index}`,
  authors: [{ name: '著者', role: '著者' }],
  copies: [{ quantity: 1, acquisitionCondition: 'new' }],
})

for (const width of [390, 1280]) {
  test(`the books are shown as covers at ${width}px`, async ({
    page,
    owner,
    library,
  }) => {
    const [first] = await library.addAll([book(1), book(2), book(3)])
    await page.setViewportSize({ width, height: 900 })
    await owner.enter(page, '/new/library')
    const covers = page.getByRole('list', { name: '本の一覧' })
    await expect(covers.getByRole('listitem')).toHaveCount(3)
    await expect(page.getByRole('banner').getByText('3冊')).toBeVisible()
    for (const title of ['本 1', '本 2', '本 3'])
      await expect(covers.getByRole('link', { name: title })).toBeVisible()
    // Side by side, several to a row.
    const boxes = await covers
      .getByRole('listitem')
      .evaluateAll((items) =>
        items.map((item) => item.getBoundingClientRect().top),
      )
    expect(new Set(boxes).size).toBe(1)
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true)
    await covers.getByRole('link', { name: '本 1' }).click()
    await expect(page).toHaveURL(`/library/${encodeBookId(first)}`)
  })
}

test('an empty library points to where books are added', async ({
  page,
  owner,
}) => {
  await owner.enter(page, '/new/library')
  await expect(page.getByText('まだ本はありません。')).toBeVisible()
  await page.getByRole('link', { name: 'いまの画面の蔵書へ' }).click()
  await expect(page).toHaveURL(/\/library$/)
})
