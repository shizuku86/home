import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

const id = '12345678-1234-4234-9234-123456789abc'

const detail = (fields: object) => ({
  id,
  isbn13: '9784088728407',
  priceCode: null,
  cCode: null,
  listPriceExTax: null,
  seriesId: 'series-1',
  seriesName: 'NARUTO',
  volumeNumber: '1',
  language: 'ja',
  tags: [],
  edition: null,
  title: 'NARUTO 巻ノ1',
  subtitle: null,
  publisher: '集英社',
  publishedDate: '2000-03',
  description: null,
  coverImageUrl: null,
  amazonUrl: null,
  amazonProductUrl: null,
  metadataSource: 'manual',
  metadataSourceId: null,
  authors: [{ name: '岸本斉史', role: '著者' }],
  copies: [],
  readingStatus: 'finished',
  genres: ['manga'],
  rating: null,
  locationName: null,
  ...fields,
})

async function mockDetail(page: Page, initial: object) {
  let book = detail(initial)
  const requests: { method: string; url: string; body: unknown }[] = []
  await page.route('**/api/auth/get-session*', (route) =>
    route.fulfill({
      json: {
        user: { id: 'u', name: 'Test', email: 'test@example.invalid' },
        session: { id: 's', userId: 'u', expiresAt: '2099-01-01T00:00:00Z' },
      },
    }),
  )
  await page.route('**/api/v1/**', (route) => route.fulfill({ json: [] }))
  await page.route('**/api/v1/books/series/series-1/rating', async (route) => {
    const body = route.request().postDataJSON() as { rating: number | null }
    requests.push({ method: 'PUT', url: route.request().url(), body })
    book = { ...book, rating: body.rating }
    await route.fulfill({ json: { updated: 3 } })
  })
  await page.route(`**/api/v1/books/${id}`, async (route) => {
    if (route.request().method() === 'PATCH') {
      const body = route.request().postDataJSON() as object
      requests.push({ method: 'PATCH', url: route.request().url(), body })
      book = { ...book, ...body }
    }
    await route.fulfill({ json: book })
  })
  return requests
}

test('a manga is rated as a whole series by default', async ({ page }) => {
  const requests = await mockDetail(page, {})
  await page.goto(`/library/${id}`)
  await expect(page.getByLabel('シリーズ全体（NARUTO）')).toBeChecked()
  await page.getByRole('button', { name: '4つ星' }).click()
  await expect(page.getByText(/シリーズの3冊に評価を付けました/)).toBeVisible()
  await expect(page.getByRole('button', { name: '4つ星' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  expect(requests).toEqual([
    expect.objectContaining({ method: 'PUT', body: { rating: 4 } }),
  ])

  // One volume can still differ from the rest of the series.
  await page.getByLabel('この本だけ').check()
  await page.getByRole('button', { name: '2つ星' }).click()
  await expect(page.getByText('評価を保存しました。')).toBeVisible()
  expect(requests.at(-1)).toMatchObject({
    method: 'PATCH',
    body: { rating: 2 },
  })

  await page.getByRole('button', { name: '評価を消す' }).click()
  await expect(page.getByText('評価を消しました。')).toBeVisible()
  expect(requests.at(-1)).toMatchObject({ body: { rating: null } })
})

test('other books are rated one by one by default', async ({ page }) => {
  const requests = await mockDetail(page, {
    genres: ['nonfiction'],
    seriesName: '岩波新書',
    title: 'ハイチ革命の世界史',
  })
  await page.goto(`/library/${id}`)
  await expect(page.getByLabel('この本だけ')).toBeChecked()
  await page.getByRole('button', { name: '5つ星' }).click()
  await expect(page.getByText('評価を保存しました。')).toBeVisible()
  expect(requests).toEqual([
    expect.objectContaining({ method: 'PATCH', body: { rating: 5 } }),
  ])
})

test('a book without a series has no series option', async ({ page }) => {
  await mockDetail(page, { seriesId: null, seriesName: null })
  await page.goto(`/library/${id}`)
  await expect(page.getByRole('button', { name: '3つ星' })).toBeVisible()
  await expect(page.getByLabel('この本だけ')).toHaveCount(0)
})

test('a decimal score can be typed next to the stars', async ({ page }) => {
  const requests = await mockDetail(page, { genres: ['nonfiction'] })
  await page.goto(`/library/${id}`)
  const field = page.getByLabel(/評価を数値で入力/)
  await field.fill('5.5')
  await page.getByRole('button', { name: '保存', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('1.0〜5.0')
  expect(requests).toEqual([])

  await field.fill('3.7')
  await field.press('Enter')
  await expect(page.getByText('評価を保存しました。')).toBeVisible()
  expect(requests).toEqual([
    expect.objectContaining({ method: 'PATCH', body: { rating: 3.7 } }),
  ])
  await expect(field).toHaveValue('3.7')
})

test('積読 books cannot be rated until their status changes', async ({
  page,
}) => {
  const requests = await mockDetail(page, { readingStatus: 'unread' })
  await page.goto(`/library/${id}`)
  await expect(page.getByText('積読の本は評価できません。')).toBeVisible()
  await expect(page.getByRole('button', { name: '4つ星' })).toHaveCount(0)

  // The status switches right on the page, without the editor.
  await page.getByRole('radio', { name: '挫折' }).click()
  await expect(page.getByText('「挫折」にしました。')).toBeVisible()
  await expect(page.getByRole('radio', { name: '挫折' })).toHaveAttribute(
    'aria-checked',
    'true',
  )
  expect(requests).toEqual([
    expect.objectContaining({
      method: 'PATCH',
      body: { readingStatus: 'abandoned' },
    }),
  ])
  await expect(page.getByRole('button', { name: '4つ星' })).toBeVisible()
})

test('the same score can be saved again for the whole series', async ({
  page,
}) => {
  const requests = await mockDetail(page, { genres: ['novel'], rating: 4 })
  await page.goto(`/library/${id}`)
  await expect(page.getByLabel('この本だけ')).toBeChecked()
  // Same number, other scope: saving still reaches the series.
  await page.getByLabel('シリーズ全体（NARUTO）').check()
  await page.getByRole('button', { name: '保存', exact: true }).click()
  await expect(page.getByText(/シリーズの3冊に評価を付けました/)).toBeVisible()
  expect(requests).toEqual([
    expect.objectContaining({ method: 'PUT', body: { rating: 4 } }),
  ])
})

test('tags are added on the page but removed only in the editor', async ({
  page,
}) => {
  const requests = await mockDetail(page, { tags: ['ジャンプ'] })
  await page.route('**/api/v1/books/tags', (route) =>
    route.fulfill({ json: ['ジャンプ', '再読したい'] }),
  )
  await page.route('**/api/v1/books/authors', (route) =>
    route.fulfill({ json: ['岸本斉史', '尾田栄一郎'] }),
  )
  await page.route(`**/api/v1/books/${id}/tags`, async (route) => {
    const body = route.request().postDataJSON() as { tags: string[] }
    requests.push({ method: 'POST', url: route.request().url(), body })
    // Another tab added 漫画 meanwhile; the server keeps it.
    await route.fulfill({
      json: detail({ tags: ['ジャンプ', '漫画', ...body.tags] }),
    })
  })
  await page.goto(`/library/${id}`)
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

  await field.fill('再読したい')
  await field.press('Enter')
  await expect(page.getByText('「再読したい」を追加しました。')).toBeVisible()
  expect(requests).toEqual([
    expect.objectContaining({
      method: 'POST',
      body: { tags: ['再読したい'] },
    }),
  ])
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
}) => {
  const requests = await mockDetail(page, { locationName: 'リビングの本棚' })
  await page.goto(`/library/${id}`)
  const field = page.getByLabel('一時的に置いている場所')
  await field.fill('鞄の中')
  await page.getByRole('button', { name: '記録' }).click()
  await expect(page.getByTestId('temporary-place')).toContainText(
    'いまは鞄の中',
  )
  // From one temporary place straight to another.
  const move = page.getByLabel('別の一時的な場所')
  await expect(page.getByRole('button', { name: '移した' })).toBeDisabled()
  await move.fill('車の中')
  await page.getByRole('button', { name: '移した' }).click()
  await expect(page.getByTestId('temporary-place')).toContainText(
    'いまは車の中',
  )
  await page.getByRole('button', { name: 'リビングの本棚に戻した' }).click()
  await expect(field).toBeVisible()
  expect(requests).toEqual([
    expect.objectContaining({
      method: 'PATCH',
      body: { temporaryLocation: '鞄の中' },
    }),
    expect.objectContaining({
      method: 'PATCH',
      body: { temporaryLocation: '車の中' },
    }),
    expect.objectContaining({
      method: 'PATCH',
      body: { temporaryLocation: null },
    }),
  ])
})

test('the editor sets a price for every copy, or none at all', async ({
  page,
}) => {
  const copy = (copyId: string, purchasePrice: number | null) => ({
    id: copyId,
    format: 'paper',
    quantity: 1,
    status: 'owned',
    acquisitionCondition: 'new',
    purchasePrice,
    locationName: null,
    acquiredDate: null,
    notes: null,
  })
  const requests = await mockDetail(page, {
    copies: [copy('c1', 500), copy('c2', null)],
  })
  await page.goto(`/library/${id}`)
  await page.getByRole('button', { name: '編集', exact: true }).click()
  const price = page.getByLabel('購入価格', { exact: true })
  // The copies differ, so the box starts empty and saving keeps them.
  await expect(price).toHaveValue('')
  await page.getByRole('button', { name: '変更を保存' }).click()
  await expect(page.getByText('変更を保存しました。')).toBeVisible()
  expect(requests.at(-1)?.body).not.toHaveProperty('purchasePrice')

  // Typed and emptied again, it puts every copy back to 未入力.
  await page.getByRole('button', { name: '編集', exact: true }).click()
  await price.fill('300')
  await price.fill('')
  await page.getByRole('button', { name: '変更を保存' }).click()
  await expect(page.getByText('変更を保存しました。')).toBeVisible()
  expect(requests.at(-1)?.body).toMatchObject({ purchasePrice: null })

  await page.getByRole('button', { name: '編集', exact: true }).click()
  await page.getByRole('radio', { name: '価格不明' }).check()
  await expect(price).toBeDisabled()
  await page.getByRole('button', { name: '変更を保存' }).click()
  await expect(page.getByText('変更を保存しました。')).toBeVisible()
  expect(requests.at(-1)?.body).toMatchObject({ purchasePrice: 'unknown' })
})

test("a cover other than Amazon's can be judged good by hand", async ({
  page,
}) => {
  const requests = await mockDetail(page, {
    coverImageUrl: 'https://cover.openbd.jp/9784088728407.jpg',
    coverApproved: false,
  })
  await page.goto(`/library/${id}`)
  const quality = page.getByTestId('cover-quality')
  // Saved first, then shown: the box follows the saved book.
  await quality.getByLabel('良い書影').click()
  await expect(quality.getByLabel('良い書影')).toBeChecked()
  expect(requests.at(-1)).toMatchObject({
    method: 'PATCH',
    body: { coverApproved: true },
  })
})

test("Amazon's covers are good on their own", async ({ page }) => {
  await mockDetail(page, {
    coverImageUrl:
      'https://images-na.ssl-images-amazon.com/images/P/4088728408.09.LZZZZZZZ.jpg',
  })
  await page.goto(`/library/${id}`)
  await expect(page.getByTestId('cover-quality')).toHaveText(
    'Amazonの書影です。良い書影として扱います。',
  )
})

test('an edit left for another page is there on coming back', async ({
  page,
}) => {
  const requests = await mockDetail(page, {})
  await page.goto(`/library/${id}`)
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
  expect(requests.filter((item) => item.method === 'PATCH')).toEqual([])
})

test('coming back to a book shows it at once, then the fresh copy', async ({
  page,
}) => {
  await mockDetail(page, {})
  await page.goto(`/library/${id}`)
  await expect(
    page.getByRole('heading', { name: 'NARUTO 巻ノ1' }),
  ).toBeVisible()

  // Another page, then back, with both the sign-in check and the book slow:
  // the kept copy shows anyway.
  let release = () => {}
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/api/auth/get-session*', async (route) => {
    await held
    await route.fulfill({
      json: {
        user: { id: 'u', name: 'Test', email: 'test@example.invalid' },
        session: { id: 's', userId: 'u', expiresAt: '2099-01-01T00:00:00Z' },
      },
    })
  })
  await page.route(`**/api/v1/books/${id}`, async (route) => {
    await held
    await route.fulfill({ json: detail({ title: 'NARUTO 巻ノ1 改' }) })
  })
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

test('a kept book goes when it was deleted, or belongs to someone else', async ({
  page,
}) => {
  await mockDetail(page, {})
  await page.goto(`/library/${id}`)
  await expect(
    page.getByRole('heading', { name: 'NARUTO 巻ノ1' }),
  ).toBeVisible()

  // Deleted elsewhere: the fresh read says so, and the kept copy goes.
  await page.route(`**/api/v1/books/${id}`, (route) =>
    route.fulfill({ status: 404, json: {} }),
  )
  await page.goto('data:text/html,<p>another page</p>')
  await page.goBack()
  await expect(page.getByText('本が見つかりません。')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'NARUTO 巻ノ1' })).toHaveCount(
    0,
  )
})

test("another user's sign-in never shows the last user's book", async ({
  page,
}) => {
  await mockDetail(page, {})
  await page.goto(`/library/${id}`)
  await expect(
    page.getByRole('heading', { name: 'NARUTO 巻ノ1' }),
  ).toBeVisible()

  // Signed in as someone else: their own copy shows, not the kept one.
  await page.route('**/api/auth/get-session*', (route) =>
    route.fulfill({
      json: {
        user: { id: 'other', name: 'Other', email: 'other@example.invalid' },
        session: {
          id: 's2',
          userId: 'other',
          expiresAt: '2099-01-01T00:00:00Z',
        },
      },
    }),
  )
  await page.route(`**/api/v1/books/${id}`, (route) =>
    route.fulfill({ json: detail({ title: '別の人の本' }) }),
  )
  await page.goto('data:text/html,<p>another page</p>')
  await page.goBack()
  await expect(page.getByRole('heading', { name: '別の人の本' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'NARUTO 巻ノ1' })).toHaveCount(
    0,
  )
  // What was kept for the last user is not kept for this one.
  const keys = await page.evaluate(() => Object.keys(sessionStorage))
  expect(keys.filter((key) => key.includes(':book:other:'))).toHaveLength(1)
})

/** Signs in as another user and lets the page notice, as on refocus. */
async function switchUser(page: Page) {
  await page.route('**/api/auth/get-session*', (route) =>
    route.fulfill({
      json: {
        user: { id: 'other', name: 'Other', email: 'other@example.invalid' },
        session: {
          id: 's2',
          userId: 'other',
          expiresAt: '2099-01-01T00:00:00Z',
        },
      },
    }),
  )
  // The sign-in is checked again on refocus, at most every few seconds.
  await page.waitForTimeout(6_000)
  await page.evaluate(() =>
    document.dispatchEvent(new Event('visibilitychange')),
  )
}

test("a late answer for the last user never covers the new one's", async ({
  page,
}) => {
  await mockDetail(page, {})
  let release = () => {}
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  let reads = 0
  await page.route(`**/api/v1/books/${id}`, async (route) => {
    if (++reads === 1) {
      await held
      await route.fulfill({ json: detail({}) }).catch(() => {})
      return
    }
    await route.fulfill({ json: detail({ title: '別の人の本' }) })
  })
  await page.goto(`/library/${id}`)
  await expect(page.getByText('読み込み中…')).toBeVisible()
  await switchUser(page)
  await expect(page.getByRole('heading', { name: '別の人の本' })).toBeVisible()
  release()
  await page.waitForTimeout(500)
  await expect(page.getByRole('heading', { name: '別の人の本' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'NARUTO 巻ノ1' })).toHaveCount(
    0,
  )
})

test("the last user's suggestions go with them", async ({ page }) => {
  await mockDetail(page, {})
  let first = true
  await page.route('**/api/v1/books/tags', (route) =>
    first
      ? route.fulfill({ json: ['前の人のタグ'] })
      : route.fulfill({ status: 500, json: {} }),
  )
  await page.goto(`/library/${id}`)
  const options = page.locator('datalist option')
  await expect(options.filter({ hasText: '' })).not.toHaveCount(0)
  await expect(
    page.locator('datalist option[value="前の人のタグ"]'),
  ).toHaveCount(1)
  first = false
  await switchUser(page)
  await expect(
    page.locator('datalist option[value="前の人のタグ"]'),
  ).toHaveCount(0)
})

test("with a list kept from before, this book's own names are suggested", async ({
  page,
}) => {
  await mockDetail(page, { seriesName: '新しいシリーズ' })
  // The list kept from a visit has this book with its old series.
  await page.route('**/api/v1/books', (route) =>
    route.fulfill({ json: [detail({ seriesName: '古いシリーズ' })] }),
  )
  await page.goto('/library')
  await expect(page.getByText('1冊のタイトルを登録中')).toBeVisible({
    timeout: 20_000,
  })
  const asked: string[] = []
  page.on('request', (request) => {
    if (
      /\/api\/v1\/books\/(series|tags|locations|authors)$/.test(request.url())
    )
      asked.push(request.url())
  })
  await page.goto(`/library/${id}`)
  await page.getByRole('button', { name: '編集', exact: true }).click()
  // The book as just read replaces its old copy in the suggestions.
  await expect(
    page.locator('datalist option[value="新しいシリーズ"]'),
  ).toHaveCount(1)
  await expect(
    page.locator('datalist option[value="古いシリーズ"]'),
  ).toHaveCount(0)
  expect(asked).toEqual([])
})

test("a page for another product than the ISBN's is pointed out", async ({
  page,
}) => {
  // NARUTO 1 (ISBN-10 4088728408), linked to a B0… product instead.
  const requests = await mockDetail(page, {
    amazonProductUrl: 'https://www.amazon.co.jp/dp/B0GLL2LF5D/',
  })
  await page.goto(`/library/${id}`)
  const note = page.getByTestId('amazon-link-note')
  await expect(note).toContainText('このISBNの商品ではありません')
  await expect(
    note.getByRole('link', { name: 'ISBNの販売ページを開く' }),
  ).toHaveAttribute('href', 'https://www.amazon.co.jp/dp/4088728408/')
  await note.getByRole('button', { name: 'ISBNの販売ページに変える' }).click()
  await expect(note).toHaveCount(0)
  expect(requests.at(-1)).toMatchObject({
    method: 'PATCH',
    body: { amazonProductUrl: 'https://www.amazon.co.jp/dp/4088728408/' },
  })
})

test('a reading note is written like a page, saved by itself, and downloaded', async ({
  page,
}) => {
  const requests = await mockDetail(page, {
    description: 'カタログのあらすじ',
    readingNote: null,
  })
  await page.goto(`/library/${id}`)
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
  expect(requests.at(-1)).toMatchObject({
    method: 'PATCH',
    body: { readingNote: '# 感想\n\n- 良かった' },
  })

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
}) => {
  const requests = await mockDetail(page, {
    readingNote: '## 前に書いたこと\n\n- [x] 読み終えた',
  })
  await page.goto(`/library/${id}`)
  const note = page.getByRole('textbox', { name: '読書メモ' })
  await expect(note.locator('h2')).toHaveText('前に書いたこと')
  await expect(note.locator('input[type="checkbox"]')).toBeChecked()

  // Typed, then off to the list at once: the note is saved on the way out.
  await note.locator('h2').click()
  await page.keyboard.press('End')
  await page.keyboard.type('（追記）')
  await page.getByRole('link', { name: '蔵書へ戻る' }).first().click()
  await expect(page).toHaveURL(/\/library$/)
  await expect
    .poll(() =>
      requests.some(
        (item) =>
          item.method === 'PATCH' &&
          JSON.stringify(item.body).includes('前に書いたこと（追記）'),
      ),
    )
    .toBe(true)
})

test('note saves go one at a time, each over the last saved', async ({
  page,
}) => {
  await mockDetail(page, { readingNote: null })
  const bodies: { readingNote: string; readingNoteBase: string }[] = []
  let release = () => {}
  await page.route(`**/api/v1/books/${id}`, async (route) => {
    if (route.request().method() !== 'PATCH') return route.fallback()
    const body = route.request().postDataJSON() as (typeof bodies)[number]
    bodies.push(body)
    // The first save is slow; typing goes on meanwhile.
    if (bodies.length === 1)
      await new Promise<void>((resolve) => {
        release = resolve
      })
    await route.fulfill({ json: detail({ readingNote: body.readingNote }) })
  })
  await page.goto(`/library/${id}`)
  const note = page.getByRole('textbox', { name: '読書メモ' })
  await note.click()
  await page.keyboard.type('一行目')
  await expect.poll(() => bodies.length).toBe(1)
  await page.keyboard.type('と続き')
  await page.waitForTimeout(1800)
  // Still one: the next waits for the first to finish.
  expect(bodies).toHaveLength(1)
  release()
  await expect(page.getByTestId('reading-note-status')).toHaveText('保存済み')
  expect(bodies).toEqual([
    { readingNote: '一行目', readingNoteBase: '' },
    { readingNote: '一行目と続き', readingNoteBase: '一行目' },
  ])
})

test('a note saved elsewhere meanwhile is never overwritten unasked', async ({
  page,
}) => {
  await mockDetail(page, { readingNote: '前の内容' })
  const bodies: unknown[] = []
  await page.route(`**/api/v1/books/${id}`, async (route) => {
    if (route.request().method() !== 'PATCH') return route.fallback()
    const body = route.request().postDataJSON() as { readingNoteBase: string }
    bodies.push(body)
    if (body.readingNoteBase === '前の内容')
      return route.fulfill({
        status: 409,
        json: { error: 'conflict', readingNote: '別の端末の内容' },
      })
    await route.fulfill({ json: detail({}) })
  })
  await page.goto(`/library/${id}`)
  const note = page.getByRole('textbox', { name: '読書メモ' })
  await note.click()
  await page.keyboard.press('End')
  await page.keyboard.type('（追記）')
  const alert = page.getByRole('alert')
  await expect(alert).toContainText('別のタブや端末で先に保存されています')
  await expect(page.getByTestId('reading-note-status')).toHaveText(
    '別の場所で保存された内容があります。',
  )

  // Kept: saved over the newer note, knowingly.
  await alert.getByRole('button', { name: '画面の内容で上書きする' }).click()
  await expect(page.getByTestId('reading-note-status')).toHaveText('保存済み')
  expect(bodies.at(-1)).toEqual({
    readingNote: '前の内容（追記）',
    readingNoteBase: '別の端末の内容',
  })
})

test('the other choice takes the note saved elsewhere', async ({ page }) => {
  await mockDetail(page, { readingNote: '前の内容' })
  await page.route(`**/api/v1/books/${id}`, (route) =>
    route.request().method() === 'PATCH'
      ? route.fulfill({
          status: 409,
          json: { error: 'conflict', readingNote: '別の端末の内容' },
        })
      : route.fallback(),
  )
  await page.goto(`/library/${id}`)
  const note = page.getByRole('textbox', { name: '読書メモ' })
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
}) => {
  await mockDetail(page, { readingNote: null })
  let failing = true
  const bodies: unknown[] = []
  // As the API: once a note is saved, the book is read with it.
  let saved: string | undefined
  await page.route(`**/api/v1/books/${id}`, async (route) => {
    if (route.request().method() !== 'PATCH')
      return saved === undefined
        ? route.fallback()
        : route.fulfill({ json: detail({ readingNote: saved }) })
    const body = route.request().postDataJSON() as { readingNote: string }
    bodies.push(body)
    if (failing) return route.fulfill({ status: 500, json: {} })
    saved = body.readingNote
    await route.fulfill({ json: detail({ readingNote: saved }) })
  })
  await page.goto(`/library/${id}`)
  const note = page.getByRole('textbox', { name: '読書メモ' })
  await note.click()
  await page.keyboard.type('失いたくない文')
  // The whole text failed to save, not only an earlier part of it (whose
  // failure shows while the rest still waits to be sent).
  await expect
    .poll(() => bodies.at(-1))
    .toEqual({
      readingNote: '失いたくない文',
      readingNoteBase: '',
    })
  await expect(page.getByTestId('reading-note-status')).toContainText(
    '保存できませんでした',
  )
  failing = false
  await page.reload()
  await expect(note).toHaveText('失いたくない文')
  await expect(page.getByTestId('reading-note-status')).toHaveText('保存済み')
  expect(bodies.at(-1)).toEqual({
    readingNote: '失いたくない文',
    readingNoteBase: '',
  })
})

test('what is typed while choosing is kept through a reload', async ({
  page,
}) => {
  await mockDetail(page, { readingNote: '前の内容' })
  await page.route(`**/api/v1/books/${id}`, (route) =>
    route.request().method() === 'PATCH'
      ? route.fulfill({
          status: 409,
          json: { error: 'conflict', readingNote: '別の端末の内容' },
        })
      : route.fallback(),
  )
  await page.goto(`/library/${id}`)
  const note = page.getByRole('textbox', { name: '読書メモ' })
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
})

test('a slow sign-in check shows a wait, not the sign-in page', async ({
  page,
}) => {
  await mockDetail(page, {})
  let release = () => {}
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/api/auth/get-session*', async (route) => {
    await held
    await route.fulfill({
      json: {
        user: { id: 'u', name: 'Test', email: 'test@example.invalid' },
        session: { id: 's', userId: 'u', expiresAt: '2099-01-01T00:00:00Z' },
      },
    })
  })
  await page.goto(`/library/${id}`)
  await expect(page.getByText('確認中…')).toBeVisible()
  await page.waitForTimeout(500)
  await expect(page.getByText('ログインが必要です')).toHaveCount(0)
  release()
  await expect(
    page.getByRole('heading', { name: 'NARUTO 巻ノ1' }),
  ).toBeVisible()
})

test('blocks come from a menu, with no Markdown to know', async ({ page }) => {
  const requests = await mockDetail(page, { readingNote: null })
  await page.goto(`/library/${id}`)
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
  expect(requests.at(-1)?.body).toMatchObject({
    readingNote: expect.stringMatching(/- \[ \] 牛乳を買う[\s\S]*## 感想/),
  })
})

test('a "/" stays text within a word, and after Esc', async ({ page }) => {
  await mockDetail(page, { readingNote: null })
  await page.goto(`/library/${id}`)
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
}) => {
  await mockDetail(page, { readingNote: null })
  await page.goto(`/library/${id}`)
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
}) => {
  await mockDetail(page, { readingNote: null })
  await page.goto(`/library/${id}`)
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
}) => {
  await mockDetail(page, { readingNote: null })
  await page.goto(`/library/${id}`)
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

test('a link takes only http and https', async ({ page }) => {
  await mockDetail(page, { readingNote: null })
  await page.goto(`/library/${id}`)
  const note = page.getByRole('textbox', { name: '読書メモ' })
  await note.click()
  await page.keyboard.type('出版社のページ')
  await page.keyboard.press('ControlOrMeta+a')

  const answers = ['javascript:alert(1)', 'https://example.com/']
  const alerts: string[] = []
  page.on('dialog', (dialog) => {
    if (dialog.type() === 'prompt') void dialog.accept(answers.shift())
    else {
      alerts.push(dialog.message())
      void dialog.accept()
    }
  })
  await page.getByRole('button', { name: 'リンク' }).click()
  await expect.poll(() => alerts.length).toBe(1)
  await expect(note.locator('a')).toHaveCount(0)

  await note.click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.getByRole('button', { name: 'リンク' }).click()
  await expect(note.locator('a')).toHaveAttribute(
    'href',
    'https://example.com/',
  )
})

test('the format menu fits a phone screen', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await mockDetail(page, { readingNote: '大事な言葉' })
  await page.goto(`/library/${id}`)
  const note = page.getByRole('textbox', { name: '読書メモ' })
  await note.click()
  await page.keyboard.press('ControlOrMeta+a')
  const clear = page.getByRole('button', { name: '書式を外す' })
  await expect(clear).toBeVisible()
  const box = await clear.boundingBox()
  expect(box!.x + box!.width).toBeLessThanOrEqual(375)
})
