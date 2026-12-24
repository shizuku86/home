import type { Page } from '@playwright/test'

import type { CatalogRecord } from '../apps/shared/book-catalog'
import { expect, test } from './support/fixtures'
import { isbn } from './support/isbn'

// Registering, editing and deleting books, against the real API: the
// catalog answers are set by the test (no catalog is asked), and what the
// page saves is read back from the owner's encrypted library.

/** A catalog answer for an ISBN, with `fields` over plain defaults. */
const record = (
  isbn13: string,
  fields: Partial<CatalogRecord> = {},
): CatalogRecord => ({
  isbn13,
  title: '本',
  subtitle: null,
  publisher: null,
  publishedDate: null,
  description: null,
  coverImageUrl: null,
  metadataSource: 'openbd',
  metadataSourceId: isbn13,
  amazonUrl: `https://www.amazon.co.jp/s?k=${isbn13}`,
  amazonProductUrl: null,
  authors: [],
  seriesHints: [],
  ...fields,
})

/** Lets the next writes of encrypted records fail as `failures` say. */
async function failWrites(
  page: Page,
  ...failures: (number | 'network' | 'slow')[]
) {
  await page.route('**/api/v1/sealed-items', async (route) => {
    const failure = failures.shift()
    if (failure === undefined) return route.fallback()
    if (failure === 'network') return route.abort()
    if (failure === 'slow') await new Promise((r) => setTimeout(r, 800))
    await route.fulfill({
      status: failure === 'slow' ? 500 : failure,
      json: {},
    })
  })
}

test('the library keeps its list when coming back while it is read again', async ({
  page,
  owner,
  library,
}) => {
  const book = await library.add({
    isbn: isbn('978410101002'),
    title: '保持される蔵書',
  })
  await owner.enter(page, '/old/library')
  await expect(
    page.getByRole('heading', { name: '保持される蔵書' }),
  ).toBeVisible()
  const navigation = page.getByRole('navigation', {
    name: 'メインナビゲーション',
  })
  await navigation
    .getByRole('link', { name: '食事・自炊', exact: true })
    .click()
  await expect(page).toHaveURL(/\/old\/meals$/)
  await expect(
    page.getByRole('heading', { name: '食事・自炊記録' }),
  ).toBeVisible()

  // Changed in another tab meanwhile; the next read is slow.
  await library.edit(book.id, { title: '更新された蔵書' })
  let reads = 0
  let release = () => {}
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route(/\/api\/v1\/audiences\/[^/]+\/content/, async (route) => {
    reads++
    await held
    await route.fallback()
  })
  await navigation.getByRole('link', { name: '蔵書', exact: true }).click()
  await expect.poll(() => reads).toBeGreaterThanOrEqual(1)
  await expect(
    page.getByRole('heading', { name: '保持される蔵書' }),
  ).toBeVisible()
  release()
  await expect(
    page.getByRole('heading', { name: '更新された蔵書' }),
  ).toBeVisible()
})

test('library registration only asks for the essentials after a lookup', async ({
  page,
  owner,
  library,
  backend,
}) => {
  const pageErrors: string[] = []
  page.on('pageerror', (error) => pageErrors.push(error.message))
  backend.catalog.set(
    '9784101010014',
    record('9784101010014', {
      title: '吾輩は猫である',
      publisher: '新潮社',
      publishedDate: '2003-06',
      amazonProductUrl: 'https://www.amazon.co.jp/dp/4101010013/',
      authors: [
        { name: '夏目漱石', role: '著者' },
        { name: '鈴木一郎', role: '訳者' },
      ],
      seriesHints: [
        { label: 'openBDのシリーズ・レーベル', value: '新潮文庫' },
        { label: 'openBDのレーベル番号', value: 'な-1-1' },
        { label: '国会図書館の分類(NDC)', value: '913.6' },
      ],
    }),
  )
  await library.add({
    isbn: isbn('978400000001'),
    title: 'すでにある本',
    readingStatus: 'finished',
    genres: ['novel'],
    rating: 4,
  })

  await owner.enter(page, '/old/library?sort=rating&layout=table')
  const scan = page.getByLabel('ISBN・価格コードを読み取る')
  await scan.fill('9784101010014')
  await scan.press('Enter')
  await expect(page.getByLabel('タイトル *', { exact: true })).toHaveValue(
    '吾輩は猫である',
  )
  await expect(scan).toBeFocused()
  expect(backend.catalogAsked).toEqual(['9784101010014'])
  // New books start as 積読 with the genre suggested by the lookup.
  await expect(page.getByRole('radio', { name: '積読' })).toBeChecked()
  const genres = page.getByRole('group', { name: 'ジャンル' })
  await expect(genres.getByRole('checkbox', { name: '小説' })).toBeChecked()
  // Several genres can be chosen together.
  await genres.getByRole('checkbox', { name: 'ライトノベル' }).check()
  await page.getByRole('radio', { name: '読了' }).click()
  await page.getByLabel('しまっている場所（任意）').fill('リビングの本棚')
  await expect(page.getByLabel('著者名 1')).toHaveValue('夏目漱石')
  await expect(page.getByLabel('著者 2 の役割')).toHaveValue('訳者')
  // The catalog's label fills its own field, not the series.
  await expect(page.getByLabel('シリーズ（任意）')).toHaveValue('')
  await expect(page.getByLabel('レーベル（任意）')).toHaveValue('新潮文庫')
  await expect(page.getByLabel('レーベル番号（任意）')).toHaveValue('な-1-1')
  // Only the cover is missing, so the details stay folded.
  await expect(
    page.getByRole('status').filter({ hasText: '見つからなかった項目：表紙' }),
  ).toBeVisible()
  await expect(page.getByLabel('出版社')).toBeHidden()
  await expect(page.getByLabel('版数（任意）')).toHaveCount(0)

  await page.getByRole('button', { name: '著者を追加' }).click()
  await page.getByLabel('著者名 3').fill('山田花子')
  await page.getByLabel('著者 3 の役割').selectOption('イラスト')
  await page.getByRole('button', { name: '著者 2 を削除' }).click()

  await page.getByRole('radio', { name: '表示する' }).click()
  await expect(page.getByLabel('出版社')).toHaveValue('新潮社')
  await expect(page.getByLabel('Amazon販売ページURL（任意）')).toHaveValue(
    'https://www.amazon.co.jp/dp/4101010013/',
  )

  await page.getByRole('button', { name: '蔵書に登録', exact: true }).click()
  await expect(
    page.getByRole('status').filter({ hasText: '蔵書に登録しました。' }),
  ).toBeVisible()
  // The list keeps its sort and layout and stays on screen.
  await expect(page).toHaveURL(/sort=rating/)
  await expect(page.getByTestId('book-table')).toBeVisible()
  await expect(page.getByText('蔵書を読み込み中…')).toHaveCount(0)
  const saved = (await library.all()).find(
    (book) => book.title === '吾輩は猫である',
  )
  expect(saved).toMatchObject({
    readingStatus: 'finished',
    genres: ['novel', 'light_novel'],
    locationName: 'リビングの本棚',
    label: '新潮文庫',
    labelNumber: 'な-1-1',
    amazonProductUrl: 'https://www.amazon.co.jp/dp/4101010013/',
    authors: [
      { name: '夏目漱石', role: '著者' },
      { name: '山田花子', role: 'イラスト' },
    ],
    edition: null,
  })
  expect(pageErrors).toEqual([])
})

test('a barcode reader can scan the ISBN and price code back to back', async ({
  page,
  owner,
  backend,
}) => {
  let release!: () => void
  const slowLookup = new Promise<void>((resolve) => {
    release = resolve
  })
  backend.catalog.set('9784098540877', async () => {
    await slowLookup
    return record('9784098540877', {
      title: 'ミハルの戦場 1',
      publisher: '小学館',
      seriesHints: [
        { label: '国会図書館のタイトル原文', value: 'ミハルの戦場 1' },
        { label: '国会図書館の巻', value: '1' },
      ],
    })
  })

  await owner.enter(page, '/old/library')
  const scan = page.getByLabel('ISBN・価格コードを読み取る')
  await scan.click()
  // A reader types each code followed by Enter, faster than the lookup.
  await page.keyboard.type('9784098540877\n', { delay: 5 })
  await page.keyboard.type('1920979005006\n', { delay: 5 })
  await expect(scan).toHaveValue('')
  // Another ISBN during the lookup is ignored rather than mixed in.
  await page.keyboard.type('9784101010014\n', { delay: 5 })
  await expect(
    page.getByRole('status').filter({ hasText: '検索中です' }),
  ).toBeVisible()
  release()

  await expect(page.getByLabel('タイトル *', { exact: true })).toHaveValue(
    'ミハルの戦場 1',
  )
  expect(backend.catalogAsked).toEqual(['9784098540877'])
  // The series comes from the catalog, and says so.
  await expect(page.getByLabel('シリーズ（任意）')).toHaveValue('ミハルの戦場')
  await expect(page.getByTestId('series-source-note')).toContainText(
    '書誌データから自動で入力しました',
  )
  await expect(page.getByLabel('価格コード（任意）')).toHaveValue(
    '1920979005006',
  )
  await expect(page.getByLabel('購入価格（任意）')).toHaveValue('500')
  // The C-code 0979 (comics) arrived after the lookup and sets the genre.
  await expect(
    page
      .getByRole('group', { name: 'ジャンル' })
      .getByRole('checkbox', { name: '漫画' }),
  ).toBeChecked()
  await expect(scan).toBeFocused()
})

test('library cover preview opens full size and closes', async ({
  page,
  owner,
  backend,
}) => {
  // 1x1 PNG so the test does not depend on an external image host.
  const cover =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='
  backend.catalog.set(
    '9784101010014',
    record('9784101010014', {
      title: '吾輩は猫である',
      coverImageUrl: cover,
      authors: [{ name: '夏目漱石', role: '著者' }],
    }),
  )
  await owner.enter(page, '/old/library')
  const scan = page.getByLabel('ISBN・価格コードを読み取る')
  await scan.fill('9784101010014')
  await scan.press('Enter')
  await expect(page.getByTestId('series-source-note')).toHaveCount(0)
  await page.getByRole('button', { name: '表紙プレビューを拡大' }).click()
  const dialog = page.getByRole('dialog', { name: '表紙プレビュー' })
  await expect(dialog).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await page.getByRole('button', { name: '表紙プレビューを拡大' }).click()
  await dialog.getByRole('button', { name: '閉じる' }).click()
  await expect(dialog).toBeHidden()
})

for (const failure of [400, 500, 'network'] as const) {
  test(`library retains input after ${failure} and focuses ISBN after successful retries`, async ({
    page,
    owner,
    library,
  }) => {
    await owner.enter(page, '/old/library')
    await failWrites(page, failure)
    const scan = page.getByLabel('ISBN・価格コードを読み取る')
    const title = page.getByLabel('タイトル *', { exact: true })
    const priceCode = page.getByLabel('価格コード（任意）')
    const submit = page.getByRole('button', { name: '蔵書に登録', exact: true })
    await scan.fill('9784101010014')
    await scan.press('Enter')
    // Not in any catalog: the form opens empty, and the scan field stays
    // ready for the next barcode.
    await expect(title).toBeVisible()
    await expect(scan).toBeFocused()
    await expect(scan).toHaveValue('')
    await priceCode.fill('1920195004005')
    await title.fill('連続登録する本')
    await submit.click()
    await expect(submit).toBeEnabled()
    await expect(page.getByLabel('ISBN *', { exact: true })).toHaveValue(
      '9784101010014',
    )
    await expect(title).toHaveValue('連続登録する本')
    await expect(priceCode).toHaveValue('1920195004005')
    await expect(scan).not.toBeFocused()
    expect(await library.all()).toEqual([])

    await submit.click()
    await expect(scan).toBeFocused()
    await expect(scan).toHaveValue('')
    await expect(title).toHaveCount(0)
    await expect(
      page.getByRole('status').filter({ hasText: '蔵書に登録しました。' }),
    ).toBeVisible()
    await expect(
      page.getByRole('status').filter({ hasText: '蔵書を読み込み中…' }),
    ).toHaveCount(0)
    expect((await library.all()).map((book) => book.title)).toEqual([
      '連続登録する本',
    ])
    await scan.fill('9784101010021')
    await scan.press('Enter')
    await expect(title).toBeVisible()
    await expect(scan).toBeFocused()
    await expect(priceCode).toHaveValue('')
    await expect(title).toHaveValue('')
    await title.fill('次の本')
    await submit.click()
    await expect(scan).toBeFocused()
    await expect(scan).toHaveValue('')
    await expect(title).toHaveCount(0)
    await expect.poll(async () => (await library.all()).length).toBe(2)
  })
}

test('a conflict on saving is sorted out without the user', async ({
  page,
  owner,
  library,
}) => {
  await owner.enter(page, '/old/library')
  // Another tab wrote first: the records are read again and written over.
  await failWrites(page, 409)
  const scan = page.getByLabel('ISBN・価格コードを読み取る')
  await scan.fill('9784101010014')
  await scan.press('Enter')
  await page.getByLabel('タイトル *', { exact: true }).fill('一度で登録する本')
  await page.getByRole('button', { name: '蔵書に登録', exact: true }).click()
  await expect(
    page.getByRole('status').filter({ hasText: '蔵書に登録しました。' }),
  ).toBeVisible()
  expect((await library.all()).map((book) => book.title)).toEqual([
    '一度で登録する本',
  ])
})

const detailCases = (['list', 'direct', 'full'] as const).flatMap((entry) =>
  [undefined, null, 0].map((price) => ({ entry, price })),
)
for (const { entry, price } of detailCases) {
  test(`library detail edits and deletes, from ${entry} with price ${price}`, async ({
    page,
    owner,
    library,
  }) => {
    const pageErrors: string[] = []
    page.on('pageerror', (error) => pageErrors.push(error.message))
    const { encodeBookId } = await import('../apps/shared/book-url-id')
    const book = await library.add({
      isbn: '9784101010014',
      title: '編集前の蔵書',
      tags: ['小説'],
      authors: [{ name: '著者', role: '著者' }],
      // A list price of 0 comes only from a price code that says so.
      ...(price === 0 ? { priceCode: isbn('192009300000') } : {}),
      copies: [{ acquisitionCondition: 'unknown', purchasePrice: price }],
    })
    const short = encodeBookId(book.id)
    if (entry === 'list') {
      await owner.enter(page, '/old/library')
      await page.getByRole('link', { name: book.title }).click()
    } else {
      await owner.enter(
        page,
        `/old/library/${entry === 'full' ? book.id : short}`,
      )
    }
    await expect(page).toHaveURL(
      new RegExp(`/library/${entry === 'full' ? book.id : short}$`),
    )
    await expect(page.getByRole('heading', { name: book.title })).toBeVisible()
    await expect(page.getByLabel('ISBN・価格コードを読み取る')).toHaveCount(0)
    await expect(page.getByText('0円（税抜）', { exact: true })).toHaveCount(
      price === 0 ? 1 : 0,
    )
    await expect(page.getByText('購入価格 0円', { exact: true })).toHaveCount(
      price === 0 ? 1 : 0,
    )
    await page.getByRole('button', { name: '編集', exact: true }).click()
    const title = page.getByLabel('タイトル *', { exact: true })
    await expect(title).toHaveValue(book.title)
    await title.fill('キャンセルする変更')
    await page.getByRole('button', { name: 'キャンセル' }).click()
    await expect(page.getByRole('heading', { name: book.title })).toBeVisible()
    await page.getByRole('button', { name: '編集', exact: true }).click()
    await expect(title).toHaveValue(book.title)
    await title.fill('保存後の蔵書')
    await failWrites(page, 500)
    await page.getByRole('button', { name: '変更を保存' }).click()
    await expect(
      page.getByText('更新できませんでした。', { exact: true }),
    ).toBeVisible()
    await expect(title).toHaveValue('保存後の蔵書')
    await page.getByRole('button', { name: '変更を保存' }).click()
    await expect(page.getByText('変更を保存しました。')).toBeVisible()
    await expect(
      page.getByRole('heading', { name: '保存後の蔵書' }),
    ).toBeVisible()
    // Only the title changed: the rest, the price included, is as it was.
    expect(await library.book(book.id)).toMatchObject({
      title: '保存後の蔵書',
      isbn13: '9784101010014',
      tags: ['小説'],
      authors: [{ name: '著者', role: '著者' }],
      copies: [{ purchasePrice: price ?? null }],
    })
    await page.getByRole('link', { name: '蔵書へ戻る' }).click()
    await expect(page).toHaveURL(/\/old\/library$/)
    await expect(
      page.getByRole('heading', { name: '保存後の蔵書' }),
    ).toBeVisible()
    await expect(
      page.getByRole('heading', { name: '編集前の蔵書' }),
    ).toHaveCount(0)
    await page.getByRole('link', { name: '保存後の蔵書' }).click()
    await expect(
      page.getByRole('heading', { name: '保存後の蔵書' }),
    ).toBeVisible()
    await page.getByRole('button', { name: 'この本を削除' }).click()
    const confirm = page.getByRole('dialog', { name: 'この本を削除しますか？' })
    // The first try fails slowly, so Esc can be pressed meanwhile.
    await failWrites(page, 'slow')
    await confirm.getByRole('button', { name: '削除する' }).click()
    // Esc while deleting keeps the window, which then shows the failure.
    await page.keyboard.press('Escape')
    await expect(confirm.getByRole('alert')).toHaveText(
      '削除できませんでした。',
    )
    await expect(confirm).toBeVisible()
    await confirm.getByRole('button', { name: '削除する' }).click()
    await expect(page).toHaveURL(/\/old\/library$/)
    expect(await library.book(book.id)).toBeUndefined()
    expect(pageErrors).toEqual([])
  })
}

test('series authors and old 191 price codes are reused', async ({
  page,
  owner,
  library,
  backend,
}) => {
  // The series is known from a volume already in the library.
  await library.add({
    isbn: isbn('978409129425'),
    title: '葬送のフリーレン 1',
    seriesName: '葬送のフリーレン',
    volumeNumber: '1',
    authors: [
      { name: '山田鐘人', role: '原作' },
      { name: 'アベツカサ', role: '漫画' },
    ],
  })
  backend.catalog.set(
    '9784091294265',
    record('9784091294265', {
      title: '葬送のフリーレン 2',
      publisher: '小学館',
      authors: [{ name: '山田鐘人', role: '著者' }],
      seriesHints: [
        { label: '国会図書館のタイトル原文', value: '葬送のフリーレン 2' },
        { label: '国会図書館の巻', value: '2' },
      ],
    }),
  )

  await owner.enter(page, '/old/library')
  const scan = page.getByLabel('ISBN・価格コードを読み取る')
  await scan.fill('9784091294265')
  await scan.press('Enter')
  await expect(page.getByLabel('シリーズ（任意）')).toHaveValue(
    '葬送のフリーレン',
  )
  // The previous volume's authors are used for the new one.
  await expect(page.getByLabel('著者名 1')).toHaveValue('山田鐘人')
  await expect(page.getByLabel('著者 1 の役割')).toHaveValue('原作')
  await expect(page.getByLabel('著者名 2')).toHaveValue('アベツカサ')
  await expect(page.getByLabel('著者 2 の役割')).toHaveValue('漫画')
  await expect(page.getByTestId('authors-from-series')).toBeVisible()

  // Switching to another series drops the inherited authors.
  await page.getByLabel('シリーズ（任意）').fill('別のシリーズ')
  await expect(page.getByTestId('authors-from-series')).toHaveCount(0)
  await expect(page.getByLabel('著者名 1')).toHaveValue('山田鐘人')
  await expect(page.getByLabel('著者 1 の役割')).toHaveValue('著者')
  await expect(page.getByLabel('著者名 2')).toHaveCount(0)
  await page.getByLabel('シリーズ（任意）').fill('葬送のフリーレン')

  // A price barcode from before 1997 starts with 191.
  await scan.fill('1910093006508')
  await scan.press('Enter')
  await expect(page.getByLabel('価格コード（任意）')).toHaveValue(
    '1910093006508',
  )
  await expect(page.getByText(/税込の場合あり/)).toBeVisible()
})
