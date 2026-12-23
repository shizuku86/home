import { isbn } from './support/isbn'
import { expect, test } from './support/fixtures'

// A book's page in the new UI (試作): opened by 詳細を開く at the foot of
// the library's right column, against the real API.

test('詳細を開く opens the book page: its note, copies and who sees it', async ({
  page,
  owner,
  library,
}) => {
  const [id] = await library.addAll([
    {
      isbn: isbn('978400000901'),
      title: '吾輩は猫である',
      authors: [{ name: '夏目漱石', role: '著者' }],
      copies: [
        {
          quantity: 1,
          acquisitionCondition: 'used',
          purchasePrice: 550,
          notes: '古本市で',
        },
      ],
    },
  ])
  await page.setViewportSize({ width: 1440, height: 900 })
  await owner.enter(page, '/new/library')
  await page
    .getByRole('list', { name: '本の一覧' })
    .getByRole('link', { name: '吾輩は猫である' })
    .click()
  const right = page.getByTestId('new-right')
  await right.getByRole('link', { name: '詳細を開く' }).click()
  await expect(page).toHaveURL(/\/new\/library\/[^/]+$/)
  const main = page.getByRole('main')
  await expect(
    main.getByRole('heading', { name: '吾輩は猫である', level: 2 }),
  ).toBeVisible()
  await expect(main.getByText('夏目漱石')).toBeVisible()

  // The copies, as registered.
  const copies = main.getByRole('list', { name: '所持情報' })
  await expect(copies.getByRole('listitem')).toHaveCount(1)
  await expect(copies).toContainText('中古')
  await expect(copies).toContainText('古本市で')

  // The note saves itself a moment after typing stops.
  const note = main.getByRole('textbox', { name: '読書メモ' })
  await note.click()
  await page.keyboard.type('# 感想')
  await expect(main.getByTestId('reading-note-status')).toHaveText('保存済み', {
    timeout: 10_000,
  })
  await expect
    .poll(async () => (await library.book(id))?.readingNote)
    .toBe('# 感想')

  // Who sees it: one of two, chosen only.
  const shown = main.getByRole('radiogroup', { name: '公開の範囲' })
  await expect(shown.getByRole('radio', { name: '自分だけ' })).toBeChecked()
  await shown.getByText('フォロワーに見せる', { exact: true }).click()
  await expect(
    shown.getByRole('radio', { name: 'フォロワーに見せる' }),
  ).toBeChecked()
  await expect
    .poll(async () => (await library.book(id))?.visibility)
    .toBe('public')
  await shown.getByText('自分だけ', { exact: true }).click()
  await expect
    .poll(async () => (await library.book(id))?.visibility)
    .toBe('private')

  // ← goes back to the library.
  await page.getByRole('link', { name: '蔵書に戻る' }).click()
  await expect(page).toHaveURL(/\/new\/library$/)
})
