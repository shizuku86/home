import type { Page } from '@playwright/test'

import { expect, test } from './support/fixtures'
import { isbn } from './support/isbn'
import type { Library } from './support/library'
import type { Owner } from './support/owner'

// The page of one book, against the real API: books are put in the owner's
// encrypted library first, and what the page saves is read back from it.

const naruto = (volume: number, fields: Record<string, unknown> = {}) => ({
  // Volume 1 is the real NARUTO 1 (ISBN-10 4088728408).
  isbn: isbn(volume === 1 ? '978408872840' : `97840887285${volume}`),
  title: `NARUTO 巻ノ${volume}`,
  seriesName: 'NARUTO',
  volumeNumber: String(volume),
  publisher: '集英社',
  publishedDate: '2000-03',
  authors: [{ name: '岸本斉史', role: '著者' }],
  readingStatus: 'finished',
  genres: ['manga'],
  ...fields,
})

/**
 * NARUTO 1 with `fields`, and two more volumes of its series; the page of
 * the first opened, with the keys. Its id.
 */
async function openBook(
  page: Page,
  owner: Owner,
  library: Library,
  {
    readingNote,
    ...fields
  }: { readingNote?: string | null } & Record<string, unknown> = {},
) {
  const book = await library.add(naruto(1, fields))
  if (readingNote) await library.edit(book.id, { readingNote })
  await library.add(naruto(2))
  await library.add(naruto(3))
  await owner.enter(page, `/old/library/${book.id}`)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  return book.id
}

/** Holds the reads of the encrypted records until `release` is called. */
async function holdReads(page: Page) {
  let release = () => {}
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route(/\/api\/v1\/audiences\/[^/]+\/content/, async (route) => {
    await held
    await route.fallback()
  })
  return () => release()
}

test('a manga is rated as a whole series by default', async ({
  page,
  owner,
  library,
}) => {
  const id = await openBook(page, owner, library)
  await expect(page.getByLabel('シリーズ全体（NARUTO）')).toBeChecked()
  await page.getByRole('button', { name: '4つ星' }).click()
  await expect(page.getByText(/シリーズの3冊に評価を付けました/)).toBeVisible()
  await expect(page.getByRole('button', { name: '4つ星' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  expect((await library.all()).map((book) => book.rating)).toEqual([4, 4, 4])

  // One volume can still differ from the rest of the series.
  await page.getByLabel('この本だけ').check()
  await page.getByRole('button', { name: '2つ星' }).click()
  await expect(page.getByText('評価を保存しました。')).toBeVisible()
  expect((await library.book(id))?.rating).toBe(2)
  expect((await library.all()).map((book) => book.rating).sort()).toEqual([
    2, 4, 4,
  ])

  await page.getByRole('button', { name: '評価を消す' }).click()
  await expect(page.getByText('評価を消しました。')).toBeVisible()
  expect((await library.book(id))?.rating).toBeNull()
})

test('other books are rated one by one by default', async ({
  page,
  owner,
  library,
}) => {
  const id = await openBook(page, owner, library, {
    genres: ['nonfiction'],
    seriesName: '岩波新書',
    title: 'ハイチ革命の世界史',
  })
  await expect(page.getByLabel('この本だけ')).toBeChecked()
  await page.getByRole('button', { name: '5つ星' }).click()
  await expect(page.getByText('評価を保存しました。')).toBeVisible()
  expect((await library.book(id))?.rating).toBe(5)
})

test('a book without a series has no series option', async ({
  page,
  owner,
  library,
}) => {
  await openBook(page, owner, library, { seriesName: null })
  await expect(page.getByRole('button', { name: '3つ星' })).toBeVisible()
  await expect(page.getByLabel('この本だけ')).toHaveCount(0)
})

test('a decimal score can be typed next to the stars', async ({
  page,
  owner,
  library,
}) => {
  const id = await openBook(page, owner, library, { genres: ['nonfiction'] })
  const field = page.getByLabel(/評価を数値で入力/)
  await field.fill('5.5')
  await page.getByRole('button', { name: '保存', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('1.0〜5.0')
  expect((await library.book(id))?.rating).toBeNull()

  await field.fill('3.7')
  await field.press('Enter')
  await expect(page.getByText('評価を保存しました。')).toBeVisible()
  expect((await library.book(id))?.rating).toBe(3.7)
  await expect(field).toHaveValue('3.7')
})

test('積読 books cannot be rated until their status changes', async ({
  page,
  owner,
  library,
}) => {
  const id = await openBook(page, owner, library, { readingStatus: 'unread' })
  await expect(page.getByText('積読の本は評価できません。')).toBeVisible()
  await expect(page.getByRole('button', { name: '4つ星' })).toHaveCount(0)

  // The status switches right on the page, without the editor.
  await page.getByRole('radio', { name: '挫折' }).click()
  await expect(page.getByText('「挫折」にしました。')).toBeVisible()
  await expect(page.getByRole('radio', { name: '挫折' })).toHaveAttribute(
    'aria-checked',
    'true',
  )
  expect((await library.book(id))?.readingStatus).toBe('abandoned')
  await expect(page.getByRole('button', { name: '4つ星' })).toBeVisible()
})

test('the same score can be saved again for the whole series', async ({
  page,
  owner,
  library,
}) => {
  await openBook(page, owner, library, { genres: ['novel'], rating: 4 })
  await expect(page.getByLabel('この本だけ')).toBeChecked()
  // Same number, other scope: saving still reaches the series.
  await page.getByLabel('シリーズ全体（NARUTO）').check()
  await page.getByRole('button', { name: '保存', exact: true }).click()
  await expect(page.getByText(/シリーズの3冊に評価を付けました/)).toBeVisible()
  expect((await library.all()).map((book) => book.rating)).toEqual([4, 4, 4])
})

test('tags are added on the page but removed only in the editor', async ({
  page,
  owner,
  library,
}) => {
  await library.add({
    isbn: isbn('978408882045'),
    title: '別の本',
    tags: ['再読したい'],
    authors: [{ name: '尾田栄一郎', role: '著者' }],
  })
  const id = await openBook(page, owner, library, { tags: ['ジャンプ'] })
  const field = page.getByLabel('追加するタグ')
  await expect(field).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'ジャンプを削除' }),
  ).toHaveCount(0)
  // Suggestions skip the tags the book already has.
  await expect(
    page.locator('#quick-book-tags-options option[value="再読したい"]'),
  ).toHaveCount(1)
  await expect(
    page.locator('#quick-book-tags-options option[value="ジャンプ"]'),
  ).toHaveCount(0)

  // Another tab adds 漫画 meanwhile; it is kept.
  await library.edit(id, { tags: ['ジャンプ', '漫画'] })
  await field.fill('再読したい')
  await field.press('Enter')
  await expect(page.getByText('「再読したい」を追加しました。')).toBeVisible()
  expect((await library.book(id))?.tags).toEqual(
    expect.arrayContaining(['ジャンプ', '漫画', '再読したい']),
  )
  await expect(field).toHaveValue('')
  await expect(page.getByRole('region', { name: 'タグ' })).toContainText('漫画')

  // The editor still removes tags, and offers known author names.
  await page.getByRole('button', { name: '編集' }).click()
  await expect(
    page.getByRole('button', { name: '再読したいを削除' }),
  ).toBeVisible()
  await expect(
    page.locator('#edit-book-authors-names option[value="尾田栄一郎"]'),
  ).toHaveCount(1)
  await expect(
    page.locator('#edit-book-authors-names option[value="岸本斉史"]'),
  ).toHaveCount(0)
})

test('a temporary place is recorded and cleared on the page', async ({
  page,
  owner,
  library,
}) => {
  const id = await openBook(page, owner, library, {
    locationName: 'リビングの本棚',
  })
  const field = page.getByLabel('一時的に置いている場所')
  await field.fill('鞄の中')
  await page.getByRole('button', { name: '記録' }).click()
  await expect(page.getByTestId('temporary-place')).toContainText(
    'いまは鞄の中',
  )
  expect((await library.book(id))?.temporaryLocation).toBe('鞄の中')
  // From one temporary place straight to another.
  const move = page.getByLabel('別の一時的な場所')
  await expect(page.getByRole('button', { name: '移した' })).toBeDisabled()
  await move.fill('車の中')
  await page.getByRole('button', { name: '移した' }).click()
  await expect(page.getByTestId('temporary-place')).toContainText(
    'いまは車の中',
  )
  expect((await library.book(id))?.temporaryLocation).toBe('車の中')
  await page.getByRole('button', { name: 'リビングの本棚に戻した' }).click()
  await expect(field).toBeVisible()
  expect((await library.book(id))?.temporaryLocation).toBeNull()
})

test('the editor sets a price for every copy, or none at all', async ({
  page,
  owner,
  library,
}) => {
  const id = await openBook(page, owner, library, {
    copies: [{ purchasePrice: 500 }, { purchasePrice: null }],
  })
  const prices = async () =>
    (await library.book(id))?.copies.map((copy) => copy.purchasePrice)
  await page.getByRole('button', { name: '編集', exact: true }).click()
  const price = page.getByLabel('購入価格', { exact: true })
  // The copies differ, so the box starts empty and saving keeps them.
  await expect(price).toHaveValue('')
  await page.getByRole('button', { name: '変更を保存' }).click()
  await expect(page.getByText('変更を保存しました。')).toBeVisible()
  expect(await prices()).toEqual([500, null])

  // Typed and emptied again, it puts every copy back to 未入力.
  await page.getByRole('button', { name: '編集', exact: true }).click()
  await price.fill('300')
  await price.fill('')
  await page.getByRole('button', { name: '変更を保存' }).click()
  await expect(page.getByText('変更を保存しました。')).toBeVisible()
  expect(await prices()).toEqual([null, null])

  await page.getByRole('button', { name: '編集', exact: true }).click()
  await page.getByRole('radio', { name: '価格不明' }).check()
  await expect(price).toBeDisabled()
  await page.getByRole('button', { name: '変更を保存' }).click()
  await expect(page.getByText('変更を保存しました。')).toBeVisible()
  expect(
    (await library.book(id))?.copies.map((copy) => copy.priceStatus),
  ).toEqual(['unknown', 'unknown'])
})

test("a cover other than Amazon's can be judged good by hand", async ({
  page,
  owner,
  library,
}) => {
  const id = await openBook(page, owner, library, {
    coverImageUrl: 'https://cover.openbd.jp/9784088728407.jpg',
  })
  const quality = page.getByTestId('cover-quality')
  // Saved first, then shown: the box follows the saved book.
  await quality.getByLabel('良い書影').click()
  await expect(quality.getByLabel('良い書影')).toBeChecked()
  expect((await library.book(id))?.coverApproved).toBe(true)
})

test("Amazon's covers are good on their own", async ({
  page,
  owner,
  library,
}) => {
  await openBook(page, owner, library, {
    coverImageUrl:
      'https://images-na.ssl-images-amazon.com/images/P/4088728408.09.LZZZZZZZ.jpg',
  })
  await expect(page.getByTestId('cover-quality')).toHaveText(
    'Amazonの書影です。良い書影として扱います。',
  )
})

test('an edit left for another page is there on coming back', async ({
  page,
  owner,
  library,
}) => {
  const id = await openBook(page, owner, library)
  await page.getByRole('button', { name: '編集', exact: true }).click()
  const title = page.getByLabel('タイトル *', { exact: true })
  await title.fill('書きかけのタイトル')
  await page.goto('data:text/html,<p>another page</p>')
  await page.goBack()
  await expect(title).toHaveValue('書きかけのタイトル')
  await expect(page.getByText(/編集途中の内容を戻しました/)).toBeVisible()

  // Cancelling forgets it: the next visit starts from the saved book.
  await page.getByRole('button', { name: 'キャンセル' }).click()
  await page.reload()
  await expect(
    page.getByRole('heading', { name: 'NARUTO 巻ノ1' }),
  ).toBeVisible()
  await expect(title).toHaveCount(0)
  expect((await library.book(id))?.title).toBe('NARUTO 巻ノ1')
})

test('coming back to a book shows it at once, then the fresh copy', async ({
  page,
  owner,
  library,
}) => {
  const id = await openBook(page, owner, library)
  await expect(
    page.getByRole('heading', { name: 'NARUTO 巻ノ1' }),
  ).toBeVisible()

  // Changed in another tab; then another page, and back with the records
  // slow to come: the kept copy shows anyway.
  await library.edit(id, { title: 'NARUTO 巻ノ1 改' })
  const release = await holdReads(page)
  await page.goto('data:text/html,<p>another page</p>')
  await page.goBack()
  await expect(
    page.getByRole('heading', { name: 'NARUTO 巻ノ1' }),
  ).toBeVisible()
  await expect(page.getByText('確認中…')).toHaveCount(0)
  await expect(page.getByText('読み込み中…')).toHaveCount(0)
  release()
  await expect(
    page.getByRole('heading', { name: 'NARUTO 巻ノ1 改' }),
  ).toBeVisible()
})

test('a kept book goes when it was deleted elsewhere', async ({
  page,
  owner,
  library,
}) => {
  const id = await openBook(page, owner, library)
  await expect(
    page.getByRole('heading', { name: 'NARUTO 巻ノ1' }),
  ).toBeVisible()

  // Deleted elsewhere: the fresh read says so, and the kept copy goes.
  await library.remove(id)
  await page.goto('data:text/html,<p>another page</p>')
  await page.goBack()
  await expect(page.getByText('本が見つかりません。')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'NARUTO 巻ノ1' })).toHaveCount(
    0,
  )
})

/** Signs the browser in as another user, and lets the page notice it. */
async function switchUser(page: Page, owner: Owner) {
  const { Owner: Account } = await import('./support/owner')
  const other = await Account.invited(owner.backend, owner, {
    email: 'other@example.invalid',
    name: 'Other',
  })
  other.signInBrowser()
  // The sign-in is checked again on refocus, at most every few seconds.
  await page.waitForTimeout(6_000)
  await page.evaluate(() =>
    document.dispatchEvent(new Event('visibilitychange')),
  )
  return other
}

test("another user's sign-in never shows the last user's book", async ({
  page,
  owner,
  library,
}) => {
  await openBook(page, owner, library)
  await expect(
    page.getByRole('heading', { name: 'NARUTO 巻ノ1' }),
  ).toBeVisible()
  await switchUser(page, owner)
  await expect(page.getByRole('heading', { name: 'NARUTO 巻ノ1' })).toHaveCount(
    0,
  )
  // Coming back to the page as the other user: still not shown.
  await page.goto('data:text/html,<p>another page</p>')
  await page.goBack()
  await page.waitForTimeout(500)
  await expect(page.getByRole('heading', { name: 'NARUTO 巻ノ1' })).toHaveCount(
    0,
  )
})

test("a late answer for the last user never covers the new one's page", async ({
  page,
  owner,
  library,
}) => {
  const book = await library.add(naruto(1))
  await owner.enter(page, '/old/library')
  await expect(page.getByText('NARUTO 巻ノ1').first()).toBeVisible()
  const release = await holdReads(page)
  await page.goto(`/old/library/${book.id}`)
  await switchUser(page, owner)
  release()
  await page.waitForTimeout(500)
  await expect(page.getByRole('heading', { name: 'NARUTO 巻ノ1' })).toHaveCount(
    0,
  )
})

test("the last user's suggestions go with them", async ({
  page,
  owner,
  library,
}) => {
  await library.add({
    isbn: isbn('978408882045'),
    title: '別の本',
    tags: ['前の人のタグ'],
  })
  await openBook(page, owner, library)
  await expect(
    page.locator('datalist option[value="前の人のタグ"]'),
  ).toHaveCount(1)
  await switchUser(page, owner)
  await expect(
    page.locator('datalist option[value="前の人のタグ"]'),
  ).toHaveCount(0)
})

test("a page for another product than the ISBN's is pointed out", async ({
  page,
  owner,
  library,
}) => {
  // NARUTO 1 (ISBN-10 4088728408), linked to a B0… product instead.
  const id = await openBook(page, owner, library, {
    amazonProductUrl: 'https://www.amazon.co.jp/dp/B0GLL2LF5D/',
  })
  const note = page.getByTestId('amazon-link-note')
  await expect(note).toContainText('このISBNの商品ではありません')
  await expect(
    note.getByRole('link', { name: 'ISBNの販売ページを開く' }),
  ).toHaveAttribute('href', 'https://www.amazon.co.jp/dp/4088728408/')
  await note.getByRole('button', { name: 'ISBNの販売ページに変える' }).click()
  await expect(note).toHaveCount(0)
  expect((await library.book(id))?.amazonProductUrl).toBe(
    'https://www.amazon.co.jp/dp/4088728408/',
  )
})

test('a reading note is written like a page, saved by itself, and downloaded', async ({
  page,
  owner,
  library,
}) => {
  const id = await openBook(page, owner, library, {
    description: 'カタログのあらすじ',
  })
  // The summary from the catalog and the reader's own note are apart.
  await expect(page.getByRole('region', { name: 'あらすじ' })).toContainText(
    'カタログのあらすじ',
  )
  const note = page.getByRole('textbox', { name: '読書メモ' })
  await note.click()
  // Markdown marks turn into formatting as they are typed.
  await page.keyboard.type('# 感想')
  await page.keyboard.press('Enter')
  await page.keyboard.type('- 良かった')
  await expect(note.locator('h1')).toHaveText('感想')
  await expect(note.locator('ul li')).toHaveText('良かった')

  // Saved a moment after typing stops, as Markdown.
  const status = page.getByTestId('reading-note-status')
  await expect(status).toHaveText('保存済み', { timeout: 10_000 })
  expect((await library.book(id))?.readingNote).toBe('# 感想\n\n- 良かった')

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Markdownで保存' }).click(),
  ])
  expect(download.suggestedFilename()).toBe('NARUTO 巻ノ1-読書メモ.md')
  const path = await download.path()
  const fs = await import('node:fs/promises')
  expect(await fs.readFile(path, 'utf8')).toBe('# 感想\n\n- 良かった\n')
})

test('a note shows as written, and leaving saves what was not yet saved', async ({
  page,
  owner,
  library,
}) => {
  const book = await library.add(naruto(1))
  const id = (
    await library.edit(book.id, {
      readingNote: '## 前に書いたこと\n\n- [x] 読み終えた',
    })
  ).id
  await owner.enter(page, `/old/library/${id}`)
  const note = page.getByRole('textbox', { name: '読書メモ' })
  await expect(note.locator('h2')).toHaveText('前に書いたこと')
  await expect(note.locator('input[type="checkbox"]')).toBeChecked()

  // Typed, then off to the list at once: the note is saved on the way out.
  await note.locator('h2').click()
  await page.keyboard.press('End')
  await page.keyboard.type('（追記）')
  await page.getByRole('link', { name: '蔵書へ戻る' }).first().click()
  await expect(page).toHaveURL(/\/old\/library$/)
  await expect
    .poll(async () => (await library.book(id))?.readingNote)
    .toContain('前に書いたこと（追記）')
})

test('note saves go one at a time, each over the last saved', async ({
  page,
  owner,
  library,
}) => {
  const id = await openBook(page, owner, library)
  // The first save is slow; typing goes on meanwhile.
  let writes = 0
  let release = () => {}
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/api/v1/sealed-items', async (route) => {
    if (++writes === 1) await held
    await route.fallback()
  })
  const note = page.getByRole('textbox', { name: '読書メモ' })
  await note.click()
  await page.keyboard.type('一行目')
  await expect.poll(() => writes).toBe(1)
  await page.keyboard.type('と続き')
  await page.waitForTimeout(1800)
  // Still one: the next waits for the first to finish.
  expect(writes).toBe(1)
  release()
  await expect(page.getByTestId('reading-note-status')).toHaveText('保存済み')
  expect(writes).toBe(2)
  expect((await library.book(id))?.readingNote).toBe('一行目と続き')
})

test('a note saved elsewhere meanwhile is never overwritten unasked', async ({
  page,
  owner,
  library,
}) => {
  const book = await library.add(naruto(1))
  await library.edit(book.id, { readingNote: '前の内容' })
  await owner.enter(page, `/old/library/${book.id}`)
  const note = page.getByRole('textbox', { name: '読書メモ' })
  await expect(note).toHaveText('前の内容')
  // Another device saves its note meanwhile.
  await library.edit(book.id, {
    readingNote: '別の端末の内容',
    readingNoteBase: '前の内容',
  })
  await note.click()
  await page.keyboard.press('End')
  await page.keyboard.type('（追記）')
  const alert = page.getByRole('alert')
  await expect(alert).toContainText('別のタブや端末で先に保存されています')
  await expect(page.getByTestId('reading-note-status')).toHaveText(
    '別の場所で保存された内容があります。',
  )
  expect((await library.book(book.id))?.readingNote).toBe('別の端末の内容')

  // Kept: saved over the newer note, knowingly.
  await alert.getByRole('button', { name: '画面の内容で上書きする' }).click()
  await expect(page.getByTestId('reading-note-status')).toHaveText('保存済み')
  expect((await library.book(book.id))?.readingNote).toBe('前の内容（追記）')
})

test('the other choice takes the note saved elsewhere', async ({
  page,
  owner,
  library,
}) => {
  const book = await library.add(naruto(1))
  await library.edit(book.id, { readingNote: '前の内容' })
  await owner.enter(page, `/old/library/${book.id}`)
  const note = page.getByRole('textbox', { name: '読書メモ' })
  await expect(note).toHaveText('前の内容')
  await library.edit(book.id, {
    readingNote: '別の端末の内容',
    readingNoteBase: '前の内容',
  })
  await note.click()
  await page.keyboard.type('書きかけ')
  await page
    .getByRole('alert')
    .getByRole('button', { name: '保存されている内容に戻す' })
    .click()
  await expect(note).toHaveText('別の端末の内容')
  await expect(page.getByTestId('reading-note-status')).toHaveText('保存済み')
})

test('an unsaved note waits in the tab and is sent on the next visit', async ({
  page,
  owner,
  library,
}) => {
  const id = await openBook(page, owner, library)
  // Saving fails for now.
  let failing = true
  await page.route('**/api/v1/sealed-items', (route) =>
    failing ? route.fulfill({ status: 500, json: {} }) : route.fallback(),
  )
  const note = page.getByRole('textbox', { name: '読書メモ' })
  await note.click()
  await page.keyboard.type('失いたくない文')
  await expect(page.getByTestId('reading-note-status')).toContainText(
    '保存できませんでした',
  )
  expect((await library.book(id))?.readingNote).toBeNull()
  failing = false
  await page.reload()
  await expect(note).toHaveText('失いたくない文')
  await expect(page.getByTestId('reading-note-status')).toHaveText('保存済み')
  expect((await library.book(id))?.readingNote).toBe('失いたくない文')
})

test('what is typed while choosing is kept through a reload', async ({
  page,
  owner,
  library,
}) => {
  const book = await library.add(naruto(1))
  await library.edit(book.id, { readingNote: '前の内容' })
  await owner.enter(page, `/old/library/${book.id}`)
  const note = page.getByRole('textbox', { name: '読書メモ' })
  await expect(note).toHaveText('前の内容')
  await library.edit(book.id, {
    readingNote: '別の端末の内容',
    readingNoteBase: '前の内容',
  })
  await note.click()
  await page.keyboard.press('End')
  await page.keyboard.type('（追記）')
  await expect(page.getByRole('alert')).toBeVisible()
  // More typed while the choice is on screen, then the page reloads.
  await note.click()
  await page.keyboard.press('End')
  await page.keyboard.type('さらに')
  await page.reload()
  await expect(note).toHaveText('前の内容（追記）さらに')
  // Still not saved over the other note: the choice comes back.
  await expect(page.getByRole('alert')).toBeVisible()
  expect((await library.book(book.id))?.readingNote).toBe('別の端末の内容')
})

test('a slow sign-in check shows a wait, not the sign-in page', async ({
  page,
  owner,
  library,
}) => {
  const id = await openBook(page, owner, library)
  let release = () => {}
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/api/auth/get-session*', async (route) => {
    await held
    await route.fallback()
  })
  await page.goto('data:text/html,<p>another page</p>')
  await page.goto(`/old/library/${id}`)
  await expect(page.getByText('確認中…')).toBeVisible()
  await page.waitForTimeout(500)
  await expect(page.getByText('ログインが必要です')).toHaveCount(0)
  release()
  await expect(
    page.getByRole('heading', { name: 'NARUTO 巻ノ1' }),
  ).toBeVisible()
})

test('blocks come from a menu, with no Markdown to know', async ({
  page,
  owner,
  library,
}) => {
  const id = await openBook(page, owner, library, { readingNote: null })
  const note = page.getByRole('textbox', { name: '読書メモ' })
  const menu = page.getByRole('menu', { name: '挿入するもの' })
  await note.click()

  // "/" opens the menu; typing narrows it; Enter picks.
  await page.keyboard.type('/')
  await expect(menu).toBeVisible()
  await page.keyboard.type('check')
  await expect(menu.getByRole('menuitem')).toHaveCount(1)
  await page.keyboard.press('Enter')
  await expect(menu).toHaveCount(0)
  await page.keyboard.type('牛乳を買う')
  await expect(note.locator('ul[data-type="taskList"]')).toContainText(
    '牛乳を買う',
  )

  // The 挿入 button opens the same menu, for a tap.
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: '挿入' }).click()
  await menu.getByRole('menuitem', { name: /見出し2/ }).click()
  await page.keyboard.type('感想')
  await expect(note.locator('h2')).toHaveText('感想')

  await expect(page.getByTestId('reading-note-status')).toHaveText('保存済み', {
    timeout: 10_000,
  })
  expect((await library.book(id))?.readingNote).toMatch(
    /- \[ \] 牛乳を買う[\s\S]*## 感想/,
  )
})

test('a "/" stays text within a word, and after Esc', async ({
  page,
  owner,
  library,
}) => {
  await openBook(page, owner, library, { readingNote: null })
  const note = page.getByRole('textbox', { name: '読書メモ' })
  await note.click()
  const menu = page.getByRole('menu', { name: '挿入するもの' })
  // Within a word, as in a URL, "/" is only text.
  await page.keyboard.type('A/B ')
  await expect(menu).toHaveCount(0)
  await page.keyboard.type('/')
  await expect(menu).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(menu).toHaveCount(0)
  await page.keyboard.type('C')
  await expect(menu).toHaveCount(0)
  await expect(note).toHaveText('A/B /C')
})

test('selected text is made bold, and stays bold on a second press', async ({
  page,
  owner,
  library,
}) => {
  await openBook(page, owner, library, { readingNote: null })
  const note = page.getByRole('textbox', { name: '読書メモ' })
  await note.click()
  await page.keyboard.type('大事な言葉')
  await page.keyboard.press('ControlOrMeta+a')
  const bold = page.getByRole('button', { name: '太字' })
  await bold.click()
  await bold.click()
  await expect(note.locator('strong')).toHaveText('大事な言葉')
  await page.getByRole('button', { name: '書式を外す' }).click()
  await expect(note.locator('strong')).toHaveCount(0)
})

test('Enter that confirms a Japanese conversion is not a menu pick', async ({
  page,
  owner,
  library,
}) => {
  await openBook(page, owner, library, { readingNote: null })
  const note = page.getByRole('textbox', { name: '読書メモ' })
  await note.click()
  await page.keyboard.type('/')
  const menu = page.getByRole('menu', { name: '挿入するもの' })
  await expect(menu).toBeVisible()
  // The Enter an IME uses to confirm its conversion.
  await note.evaluate((element) =>
    element.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Enter',
        isComposing: true,
        bubbles: true,
        cancelable: true,
      }),
    ),
  )
  // Nothing was picked: the "/" is still there and no block changed.
  await expect(note).toContainText('/')
  await expect(note.locator('h1, h2, h3, ul, ol, blockquote')).toHaveCount(0)
})

test('the 挿入 menu works from the keyboard and closes every way', async ({
  page,
  owner,
  library,
}) => {
  await openBook(page, owner, library, { readingNote: null })
  const note = page.getByRole('textbox', { name: '読書メモ' })
  const menu = page.getByRole('menu', { name: '挿入するもの' })
  const insert = page.getByRole('button', { name: '挿入' })

  // Esc closes it, and the text has the keyboard again.
  await insert.click()
  await expect(menu.getByRole('menuitem').first()).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(menu).toHaveCount(0)
  await expect(note).toBeFocused()

  // A click back in the text closes it too.
  await insert.click()
  await note.click()
  await expect(menu).toHaveCount(0)

  // Arrows move, Enter picks: the second item is 見出し1.
  await insert.click()
  await page.keyboard.press('ArrowDown')
  await expect(menu.getByRole('menuitem', { name: /見出し1/ })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(menu).toHaveCount(0)
  await page.keyboard.type('題')
  await expect(note.locator('h1')).toHaveText('題')
})

test('a link takes only http and https', async ({ page, owner, library }) => {
  await openBook(page, owner, library, { readingNote: null })
  const note = page.getByRole('textbox', { name: '読書メモ' })
  await note.click()
  await page.keyboard.type('出版社のページ')
  await page.keyboard.press('ControlOrMeta+a')

  const linking = page.getByRole('dialog', { name: 'リンクを入れる' })
  const address = linking.getByRole('textbox', { name: 'リンク先のURL' })
  await page.getByRole('button', { name: 'リンク' }).click()
  await address.fill('javascript:alert(1)')
  await linking.getByRole('button', { name: 'リンクにする' }).click()
  await expect(linking.getByRole('alert')).toHaveText(
    'http:// か https:// で始まるURLを入れてください。',
  )
  await expect(note.locator('a')).toHaveCount(0)

  // The words chosen before asking become the link.
  await address.fill('https://example.com/')
  await linking.getByRole('button', { name: 'リンクにする' }).click()
  await expect(linking).toBeHidden()
  await expect(note.locator('a')).toHaveAttribute(
    'href',
    'https://example.com/',
  )
  await expect(note.locator('a')).toHaveText('出版社のページ')
})

test('the format menu fits a phone screen', async ({
  page,
  owner,
  library,
}) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await openBook(page, owner, library, { readingNote: '大事な言葉' })
  const note = page.getByRole('textbox', { name: '読書メモ' })
  await note.click()
  await page.keyboard.press('ControlOrMeta+a')
  const clear = page.getByRole('button', { name: '書式を外す' })
  await expect(clear).toBeVisible()
  const box = await clear.boundingBox()
  expect(box!.x + box!.width).toBeLessThanOrEqual(375)
})
