import type { Page } from '@playwright/test'

import { encodeBookId } from '../apps/shared/book-url-id'
import { expect, test } from './support/fixtures'
import { isbn } from './support/isbn'
import type { Library } from './support/library'
import type { Owner } from './support/owner'

// The library list, against the real API: 70 books are put in the owner's
// encrypted library first (or the few a test needs), and what the page
// saves is read back from it.

const book = (index: number, fields: object = {}) => ({
  isbn: isbn(`978400000${String(index).padStart(3, '0')}`),
  title: `本 ${String(index).padStart(2, '0')}`,
  amazonUrl:
    index === 1 ? 'https://www.amazon.co.jp/s?k=9784000000001' : undefined,
  // Odd books belong to シリーズA with their number as the volume.
  seriesName: index % 2 ? 'シリーズA' : null,
  volumeNumber: index % 2 ? String(index) : null,
  label: index === 2 ? '角川文庫' : null,
  authors: [{ name: index === 7 ? '探す著者' : '著者', role: '著者' }],
  copies: [
    {
      quantity: 1,
      acquisitionCondition: 'new',
      purchasePrice: index < 10 ? 500 : null,
    },
  ],
  readingStatus: index % 3 === 0 ? 'finished' : 'unread',
  // Finished books are rated: シリーズA (odd) 4.0, the others 3.0.
  rating: index % 3 === 0 ? (index % 2 ? 4 : 3) : null,
  genres: ['manga'],
  locationName: index < 5 ? '本棚' : null,
  ...fields,
})

/** Books 0–69, registered in turn: book 0 first, book 69 last. */
const seventy = () => Array.from({ length: 70 }, (_, i) => book(i))

/**
 * Puts `books` in the library and opens `path` with the keys: the ids of
 * the books, in their order.
 */
async function enter(
  page: Page,
  owner: Owner,
  library: Library,
  path: string,
  books = seventy(),
) {
  const ids = await library.addAll(books)
  await owner.enter(page, path)
  return ids
}

/** The address of a book's page. */
const pageOf = (id: string) => new RegExp(`/library/${encodeBookId(id)}$`)

/** Holds the reads of the encrypted records until the returned call. */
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

const filters = (page: Page) => page.getByRole('dialog', { name: '絞り込み' })
const openFilters = (page: Page) =>
  page
    .getByRole('button', { name: /絞り込み/ })
    .first()
    .click()
const closeDialog = (page: Page) =>
  page.getByRole('dialog').getByRole('button', { name: '閉じる' }).click()

test('the list shows every book as it scrolls, with filters and sort', async ({
  page,
  owner,
  library,
}) => {
  const ids = await enter(
    page,
    owner,
    library,
    '/old/library?layout=card&group=book',
  )
  const cards = page.getByTestId('book-list').locator('article')
  // The first visit may wait for the dev server to compile the page.
  await expect(page.getByText('70冊のタイトルを登録中')).toBeVisible({
    timeout: 20_000,
  })
  await expect(cards).toHaveCount(30)
  // Series and volume order by default: シリーズA 1 comes first.
  await expect(page.getByLabel('並び順')).toHaveValue('series')
  await expect(cards.first()).toContainText('本 01')

  // Reaching the end of the list loads the rest.
  await page
    .getByRole('button', { name: /さらに表示/ })
    .scrollIntoViewIfNeeded()
  await expect(cards).toHaveCount(60)
  await page
    .getByRole('button', { name: /さらに表示/ })
    .scrollIntoViewIfNeeded()
  await expect(cards).toHaveCount(70)
  await expect(page.getByRole('button', { name: /さらに表示/ })).toHaveCount(0)

  // One button opens every filter in a window; each takes several values.
  await openFilters(page)
  await filters(page).getByLabel('読了').check()
  await expect(page.getByText('70冊中 24冊が該当')).toBeVisible()
  await filters(page).getByLabel('積読').check()
  await expect(page.getByText('70冊中 70冊が該当')).toBeVisible()
  await filters(page).getByLabel('本棚').check()
  await expect(page.getByText('70冊中 5冊が該当')).toBeVisible()
  await filters(page).getByLabel('積読').uncheck()
  await expect(page.getByText('70冊中 2冊が該当')).toBeVisible()
  await closeDialog(page)
  await expect(filters(page)).toBeHidden()
  // What is filtered stays in sight outside the window.
  await expect(page.getByTestId('filter-conditions')).toHaveText(
    '絞り込み中：読書状況「読了」　置き場所「本棚」',
  )
  await page.getByLabel('並び順').selectOption('title')
  await expect(cards).toHaveCount(2)
  await expect(cards.first()).toContainText('本 00')

  // The view lives in the URL, so it survives leaving and coming back.
  await page.reload()
  await expect(page.getByText('70冊中 2冊が該当')).toBeVisible()
  await openFilters(page)
  await expect(filters(page).getByLabel('読了')).toBeChecked()
  await expect(filters(page).getByLabel('本棚')).toBeChecked()

  await page.getByRole('button', { name: '絞り込みを解除' }).click()
  await expect(filters(page).getByLabel('読了')).not.toBeChecked()
  // Series can be chosen, narrowed by a search inside the filter.
  await filters(page).getByPlaceholder('シリーズを探す').fill('A')
  await filters(page)
    .getByLabel(/シリーズA/)
    .check()
  await expect(page.getByText('70冊中 35冊が該当')).toBeVisible()
  await page.getByRole('button', { name: '35冊を表示' }).click()
  await expect(filters(page)).toBeHidden()
  await page.getByRole('button', { name: '条件をすべて解除' }).click()
  await expect(page.getByText('全70冊')).toBeVisible()

  await page.getByLabel('蔵書を検索').fill('探す')
  await expect(cards).toHaveCount(1)
  await expect(cards.first()).toContainText('本 07')
  await page.getByLabel('蔵書を検索').fill('該当しない言葉')
  await expect(page.getByText('条件に合う本がありません。')).toBeVisible()
})

test('status-first sorts put 積読 or 読書中 on top', async ({
  page,
  owner,
  library,
}) => {
  const ids = await enter(
    page,
    owner,
    library,
    '/old/library?layout=card&group=book',
  )
  const cards = page.getByTestId('book-list').locator('article')
  await page.getByLabel('並び順').selectOption('unreadFirst')
  // シリーズA 1 is unread; 本 00 (finished) moves below every unread book.
  await expect(cards.first()).toContainText('本 01')
  await page.getByLabel('並び順').selectOption('added')
  await expect(cards.first()).toContainText('本 69')
})

test('a card or a table row opens the book', async ({
  page,
  owner,
  library,
}) => {
  const ids = await enter(
    page,
    owner,
    library,
    '/old/library?layout=card&group=book',
  )
  const card = page.getByTestId('book-list').locator('article').first()
  // The old text link is gone; the Amazon link is a larger button instead.
  await expect(card.getByRole('link', { name: '詳細・編集' })).toHaveCount(0)
  await expect(card.getByRole('link', { name: /Amazonで検索/ })).toBeVisible()
  // Clicking an empty part of the card opens the detail page.
  await card.click({ position: { x: 200, y: 100 } })
  await expect(page).toHaveURL(pageOf(ids[1]))

  await page.goto('/old/library?layout=card&group=book')
  await page.getByRole('radio', { name: '表', exact: true }).click()
  await expect(page).toHaveURL(/layout=table/)
  const rows = page.getByTestId('book-table').locator('tbody tr')
  // The text-only table shows every row at once.
  await expect(rows).toHaveCount(70)
  await expect(page.getByTestId('book-table').locator('img')).toHaveCount(0)
  await rows.nth(1).getByRole('cell').nth(2).click()
  await expect(page).toHaveURL(pageOf(ids[3]))

  // The table layout survives coming back.
  await page.goBack()
  await expect(page.getByTestId('book-table')).toBeVisible()
})

test('the table scrollbar and back link stay on screen', async ({
  page,
  owner,
  library,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  const ids = await enter(page, owner, library, '/old/library?layout=table')
  const frame = page.getByTestId('book-table-frame')
  await frame.scrollIntoViewIfNeeded()
  const box = await frame.evaluate((element) => {
    const rect = element.getBoundingClientRect()
    return {
      height: rect.height,
      scrolls: element.scrollHeight > element.clientHeight,
    }
  })
  // The frame scrolls on its own and is shorter than the window, so its
  // horizontal scrollbar can be seen together with the rows.
  expect(box.scrolls).toBe(true)
  expect(box.height).toBeLessThan(720)

  await page.mouse.wheel(0, 5000)
  const back = page.getByRole('link', { name: 'ホームへ戻る' })
  await expect(back).toBeInViewport()
})

test('a copy of the table scrollbar follows the bottom of the screen', async ({
  page,
  owner,
  library,
}) => {
  // Narrow enough for the table to scroll sideways, wide enough for cards.
  await page.setViewportSize({ width: 700, height: 600 })
  const ids = await enter(page, owner, library, '/old/library?layout=table')
  const frame = page.getByTestId('book-table-frame')
  const bar = page.getByTestId('book-table-scrollbar')
  await expect(frame).toBeVisible({ timeout: 20_000 })
  // Scroll until the table starts partway down the window: the frame's own
  // scrollbar is still below the screen, so the copy sits at the bottom.
  await frame.evaluate((element) =>
    window.scrollTo(0, element.getBoundingClientRect().top + scrollY - 200),
  )
  await expect(bar).toBeVisible()
  const barBox = await bar.boundingBox()
  expect(barBox!.y + barBox!.height).toBeGreaterThan(590)
  expect(barBox!.y + barBox!.height).toBeLessThanOrEqual(601)

  // Scrolling the copy scrolls the table, and the other way round.
  await bar.evaluate((element) => {
    element.scrollLeft = 120
  })
  await expect
    .poll(() => frame.evaluate((element) => element.scrollLeft))
    .toBe(120)
  await frame.evaluate((element) => {
    element.scrollLeft = 40
  })
  await expect
    .poll(() => bar.evaluate((element) => element.scrollLeft))
    .toBe(40)

  // Once the frame's bottom edge is on screen, its own scrollbar is enough.
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  await expect(bar).toBeHidden()
})

test('finds new copies whose price is not filled in', async ({
  page,
  owner,
  library,
}) => {
  const ids = await enter(page, owner, library, '/old/library?layout=card')
  await expect(page.getByText('70冊のタイトルを登録中')).toBeVisible({
    timeout: 20_000,
  })
  // Books 10–69 were bought new without a price.
  await page
    .getByRole('button', { name: '価格が未入力の新品60冊を表示' })
    .click()
  await expect(page).toHaveURL(/condition=/)
  await expect(page.getByText('70冊中 60冊が該当')).toBeVisible()

  await openFilters(page)
  await expect(filters(page).getByLabel('新品')).toBeChecked()
  await expect(filters(page).getByLabel('未入力')).toBeChecked()
  await filters(page).getByLabel('未入力').uncheck()
  await filters(page).getByLabel('入力済み').check()
  await expect(page.getByText('70冊中 10冊が該当')).toBeVisible()
})

test('no price and an unknown price are not a price still to enter', async ({
  page,
  owner,
  library,
}) => {
  const copy = (purchasePrice: 'none' | 'unknown') => ({
    quantity: 1,
    acquisitionCondition: 'new',
    purchasePrice,
  })
  const ids = await enter(
    page,
    owner,
    library,
    '/old/library?layout=table&group=book',
    [
      book(10, { copies: [copy('none')] }),
      book(12, { copies: [copy('unknown')] }),
      book(11),
      book(1),
    ],
  )
  const prices = async () =>
    (await library.book(ids[2]))?.copies.map((c) => [
      c.purchasePrice,
      c.priceStatus,
    ])
  // Only book 11 still waits for its price.
  await expect(page.getByTestId('purchase-total')).toContainText(
    '価格不明の1冊は含みません',
    { timeout: 20_000 },
  )
  await page
    .getByRole('button', { name: '価格が未入力の新品1冊を表示' })
    .click()
  await expect(page.getByText('4冊中 1冊が該当')).toBeVisible()
  await openFilters(page)
  await filters(page).getByLabel('未入力').uncheck()
  await filters(page).getByLabel('価格なし').check()
  await expect(page.getByText('4冊中 1冊が該当')).toBeVisible()
  await filters(page).getByLabel('価格不明').check()
  await expect(page.getByText('4冊中 2冊が該当')).toBeVisible()
  await closeDialog(page)

  // Many books at once.
  await page.getByRole('button', { name: '条件をすべて解除' }).click()
  await page.getByRole('checkbox', { name: '本 11を選択' }).check()
  await page
    .getByTestId('bulk-bar')
    .getByRole('button', { name: 'まとめて設定' })
    .click()
  const edit = page.getByRole('dialog', { name: 'まとめて設定' })
  const price = edit.getByRole('checkbox', { name: '購入価格', exact: true })
  const apply = edit.getByRole('button', { name: '1冊に1項目を適用' })
  await price.check()
  // Left empty, the price would be cleared on every copy: asked first.
  const confirm = page.getByRole('dialog', { name: '空にしますか？' })
  await apply.click()
  await expect(confirm).toContainText('1冊の購入価格を空にします。')
  await confirm.getByRole('button', { name: '閉じる' }).click()
  await expect(confirm).toBeHidden()
  await edit.getByRole('radio', { name: '価格なし' }).check()
  await expect(edit.getByLabel('新しい購入価格')).toBeDisabled()
  await apply.click()
  await expect(edit.getByRole('status')).toHaveText(
    '1冊を更新しました（購入価格：価格なし）。',
  )
  expect(await prices()).toEqual([[null, 'none']])
  // Nothing stays chosen after applying.
  await expect(price).not.toBeChecked()
  await price.check()
  await edit.getByRole('radio', { name: '価格不明' }).check()
  await apply.click()
  await expect(edit.getByRole('status')).toContainText('価格不明')
  expect(await prices()).toEqual([[null, 'unknown']])
  await price.check()
  await edit.getByRole('radio', { name: '金額' }).check()
  await edit.getByLabel('新しい購入価格').fill('660')
  await apply.click()
  await expect(edit.getByRole('status')).toContainText('660円')
  expect(await prices()).toEqual([[660, null]])
})

test('series collapse into one entry and open again', async ({
  page,
  owner,
  library,
}) => {
  const ids = await enter(page, owner, library, '/old/library?layout=card')
  await expect(page.getByText('70冊のタイトルを登録中')).toBeVisible({
    timeout: 20_000,
  })
  // Until the user chooses, every book is shown on its own.
  await expect(page.getByRole('radio', { name: '1冊ずつ' })).toBeChecked()
  await page.getByRole('radio', { name: 'シリーズごと' }).click()
  await expect(page).toHaveURL(/group=series/)
  // 35 odd books of シリーズA become one entry next to 35 loose books.
  await expect(page.getByText('（シリーズをまとめて36件）')).toBeVisible()
  const series = page.getByTestId('series-card')
  await expect(series).toHaveCount(1)
  await expect(series).toContainText('シリーズA')
  await expect(series).toContainText('35冊（1〜69巻）')
  // Every rated volume of シリーズA has 4.0, so that one score is shown.
  await expect(series.getByRole('img', { name: /評価 4\.0/ })).toBeVisible()
  await expect(series).toContainText('積読 23・読了 12')

  await series.getByRole('button', { name: 'シリーズA' }).click()
  await expect(page.getByText('70冊中 35冊が該当')).toBeVisible()
  await expect(page.getByTestId('series-card')).toHaveCount(0)
  await page.getByRole('button', { name: '条件をすべて解除' }).click()
  await expect(page.getByTestId('series-card')).toHaveCount(1)

  await page.getByRole('radio', { name: '表', exact: true }).click()
  await expect(page.getByTestId('series-row')).toContainText(
    'シリーズA（35冊）',
  )
})

test('filters by a score range and unrated books', async ({
  page,
  owner,
  library,
}) => {
  const ids = await enter(page, owner, library, '/old/library?layout=card')
  await expect(page.getByText('70冊のタイトルを登録中')).toBeVisible({
    timeout: 20_000,
  })
  await openFilters(page)
  // Finished books are rated: シリーズA's 4.0, the others 3.0.
  await filters(page).getByLabel('評価の最低').fill('3.5')
  await expect(page.getByText('70冊中 12冊が該当')).toBeVisible()
  await expect(page).toHaveURL(/ratingMin=3\.5/)
  await filters(page).getByLabel('評価の最低').fill('')
  await filters(page).getByLabel('評価の最高').fill('３．５')
  await expect(page.getByText('70冊中 12冊が該当')).toBeVisible()
  await filters(page).getByLabel('未評価の本').check()
  await expect(page.getByText('70冊中 58冊が該当')).toBeVisible()
})

test('sort and filters survive opening a book until the library is left', async ({
  page,
  owner,
  library,
}) => {
  const ids = await enter(page, owner, library, '/old/library?layout=card')
  await expect(page.getByText('70冊のタイトルを登録中')).toBeVisible({
    timeout: 20_000,
  })
  await page.getByLabel('並び順').selectOption('added')
  await page.getByRole('radio', { name: 'シリーズごと' }).click()
  await expect(page).toHaveURL(/sort=added/)

  await page.getByTestId('book-list').getByRole('link').first().click()
  await expect(page).toHaveURL(/\/old\/library\/[\w-]{22}$/)
  await page.getByRole('link', { name: '蔵書へ戻る' }).first().click()
  await expect(page.getByLabel('並び順')).toHaveValue('added')
  await expect(page).toHaveURL(/group=series/)

  // Leaving the library forgets them.
  await page.getByRole('link', { name: 'ホーム', exact: true }).first().click()
  await expect(page).not.toHaveURL(/library/)
  await page.goto('/old/library?layout=card')
  await expect(page.getByLabel('並び順')).toHaveValue('series')
  await expect(page).not.toHaveURL(/sort=/)
  await expect(page.getByRole('radio', { name: '1冊ずつ' })).toBeChecked()
})

test('on phones the table only scrolls sideways and stops at its edges', async ({
  page,
  owner,
  library,
}) => {
  await page.setViewportSize({ width: 375, height: 800 })
  const ids = await enter(page, owner, library, '/old/library?layout=table')
  const frame = page.getByTestId('book-table-frame')
  await expect(frame).toBeVisible({ timeout: 20_000 })
  const style = await frame.evaluate((element) => ({
    vertical: element.scrollHeight > element.clientHeight,
    horizontal: element.scrollWidth > element.clientWidth,
    overscroll: getComputedStyle(element).overscrollBehaviorX,
  }))
  // Up-and-down swipes move the page, never the table.
  expect(style).toEqual({
    vertical: false,
    horizontal: true,
    overscroll: 'none',
  })
  await expect(page.getByTestId('book-table-scrollbar')).toBeHidden()
})

test('the column a sort uses comes right after the title', async ({
  page,
  owner,
  library,
}) => {
  // After the check box column.
  const headings = page
    .getByTestId('book-table')
    .locator('thead th:not(:first-child)')
  const ids = await enter(page, owner, library, '/old/library?layout=table')
  await expect(headings.first()).toHaveText('タイトル', { timeout: 20_000 })
  await expect(headings.nth(1)).toHaveText('シリーズ・巻')
  await expect(headings.nth(2)).toHaveText('レーベル')
  await expect(headings).not.toContainText(['登録日'])
  // Book 2 is in a label only.
  await expect(page.getByRole('row', { name: /本 02/ })).toContainText(
    '角川文庫',
  )

  await page.getByLabel('並び順').selectOption('rating')
  await expect(headings.first()).toHaveText('タイトル')
  await expect(headings.nth(1)).toHaveText('評価')
  await page.getByLabel('並び順').selectOption('unreadFirst')
  await expect(headings.nth(1)).toHaveText('状況')
  await page.getByLabel('並び順').selectOption('added')
  await expect(headings.first()).toHaveText('タイトル')
  await expect(headings.nth(1)).toHaveText('登録日')
  // Book 69 was registered last, just now.
  await expect(
    page
      .getByTestId('book-table')
      .locator('tbody tr')
      .first()
      .locator('td')
      .nth(2),
  ).toHaveText(new Date().toLocaleDateString('sv-SE'))
})

test('covers are the default, and no layout overflows a phone', async ({
  page,
  owner,
  library,
}) => {
  await page.setViewportSize({ width: 375, height: 800 })
  const ids = await enter(page, owner, library, '/old/library')
  await expect(page.getByTestId('cover-grid')).toBeVisible({ timeout: 20_000 })
  await expect(page.getByRole('radio', { name: '書影' })).toBeChecked()
  await page.getByRole('radio', { name: '表', exact: true }).click()
  await expect(page.getByTestId('book-table')).toBeVisible()
  const overflow = () =>
    page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    )
  expect(await overflow()).toBeLessThanOrEqual(0)
  // The wide table scrolls inside its frame instead of the page.
  expect(
    await page
      .getByTestId('book-table-frame')
      .evaluate((element) => element.scrollWidth > element.clientWidth),
  ).toBe(true)

  await page.getByRole('radio', { name: 'カード', exact: true }).click()
  await expect(page.getByTestId('book-list')).toBeVisible()
  expect(await overflow()).toBeLessThanOrEqual(0)
})

test('totals of new purchases and a random pick to read next', async ({
  page,
  owner,
  library,
}) => {
  const ids = await enter(page, owner, library, '/old/library?layout=card')
  // The total is always shown above the list.
  const total = page.getByTestId('purchase-total')
  await expect(total).toContainText('新品で買った本の合計 5,000円（70冊）')
  await expect(total).toContainText('価格が未入力の新品60冊を表示')

  await page.getByRole('button', { name: '読む本を選ぶ' }).click()
  await expect(page.getByRole('dialog', { name: '読む本を選ぶ' })).toBeVisible()
  // Three books by default; each slot stops spinning in turn.
  const picked = page.getByTestId('picked-book')
  await expect(picked).toHaveCount(3)
  const titles = await picked.allTextContents()
  expect(new Set(titles).size).toBe(3)
  // Only 積読 or 読書中 books are offered: finished ones are multiples of 3.
  for (const title of titles)
    expect(Number(title.replace(/\D/g, '')) % 3).not.toBe(0)

  // One slot can be drawn again; the others stay.
  await page.getByRole('button', { name: `${titles[1]}の代わりを引く` }).click()
  await expect(picked).toHaveCount(3)
  await expect(picked.nth(0)).toHaveText(titles[0])
  await expect(picked.nth(2)).toHaveText(titles[2])

  await page.getByRole('radio', { name: '1冊', exact: true }).click()
  await page.getByRole('button', { name: 'もう一度引く' }).click()
  await expect(picked).toHaveCount(1)
  await picked.click()
  await expect(page).toHaveURL(/\/old\/library\/[\w-]{22}$/)
})

test('the cover view shows books as a wall of covers', async ({
  page,
  owner,
  library,
}) => {
  const ids = await enter(page, owner, library, '/old/library?layout=card')
  await page.getByRole('radio', { name: '書影', exact: true }).click()
  await expect(page).toHaveURL(/layout=cover/)
  const grid = page.getByTestId('cover-grid')
  await expect(grid).toBeVisible()
  await expect(grid.getByRole('link').first()).toBeVisible()
})

test('Japanese input in the search box is not doubled', async ({
  page,
  owner,
  library,
}) => {
  const ids = await enter(page, owner, library, '/old/library?layout=card')
  const search = page.getByLabel('蔵書を検索')
  await search.click()
  // Simulate an IME: compose かな, update it, then commit the conversion.
  const cdp = await page.context().newCDPSession(page)
  for (const text of ['た', 'たん', 'たんさ', 'たんさく']) {
    await cdp.send('Input.imeSetComposition', {
      text,
      selectionStart: text.length,
      selectionEnd: text.length,
    })
  }
  await cdp.send('Input.insertText', { text: '探す' })
  await expect(search).toHaveValue('探す')
  // The URL catches up after the pause, without rewriting the field.
  await expect(page).toHaveURL(/q=%E6%8E%A2%E3%81%99/)
  await expect(search).toHaveValue('探す')
  await expect(page.getByTestId('book-list').locator('article')).toHaveCount(1)

  // Fast typing keeps every character exactly once.
  await search.fill('')
  await search.pressSequentially('本 0', { delay: 20 })
  await expect(search).toHaveValue('本 0')
  await page.waitForTimeout(500)
  await expect(search).toHaveValue('本 0')
})

test('with reduced motion the draw shows its books at once', async ({
  page,
  owner,
  library,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const ids = await enter(page, owner, library, '/old/library?layout=card')
  await page.getByRole('button', { name: '読む本を選ぶ' }).click()
  // No spinning: every slot is settled on the first render.
  await expect(page.getByTestId('picked-book')).toHaveCount(3, {
    timeout: 300,
  })
  const animation = await page
    .getByTestId('picked-book')
    .first()
    .locator('div')
    .first()
    .evaluate((element) => getComputedStyle(element).animationName)
  expect(animation).toBe('none')
})

test('books chosen together get one setting at once', async ({
  page,
  owner,
  library,
}) => {
  const ids = await enter(
    page,
    owner,
    library,
    '/old/library?layout=card&group=book',
  )
  const cards = page.getByTestId('book-list').locator('article')
  await expect(cards).toHaveCount(30, { timeout: 20_000 })
  const bar = page.getByTestId('bulk-bar')
  await expect(bar).toHaveCount(0)

  // Every book has its own check box; there is no mode to enter.
  await page.getByRole('checkbox', { name: '本 01を選択' }).check()
  await page.getByRole('checkbox', { name: '本 03を選択' }).check()
  await expect(bar.getByTestId('selected-count')).toHaveText('2冊を選択中')
  // The rest of a card still opens the book.
  await expect(page).toHaveURL(/\/old\/library\?/)

  await bar.getByRole('button', { name: 'まとめて設定' }).click()
  const edit = page.getByRole('dialog', { name: 'まとめて設定' })
  // Several settings change together.
  await edit.getByRole('checkbox', { name: '一時的な場所' }).check()
  await edit.getByLabel('新しい一時的な場所').fill('鞄の中')
  await edit.getByRole('checkbox', { name: '読書状態' }).check()
  await edit.getByLabel('新しい読書状態').selectOption('読書中')
  await edit.getByRole('button', { name: '2冊に2項目を適用' }).click()
  await expect(edit.getByRole('status')).toHaveText(
    '2冊を更新しました（読書状態：読書中、一時的な場所：「鞄の中」）。',
  )
  const chosen = async () =>
    [await library.book(ids[1]), await library.book(ids[3])].map((b) => [
      b?.readingStatus,
      b?.temporaryLocation,
    ])
  expect(await chosen()).toEqual([
    ['reading', '鞄の中'],
    ['reading', '鞄の中'],
  ])

  // The window stays for another setting: empty puts the books back.
  await edit.getByRole('checkbox', { name: '一時的な場所' }).check()
  await edit.getByRole('button', { name: '2冊に1項目を適用' }).click()
  await expect(edit.getByRole('status')).toContainText('元の場所に戻す')

  expect(await chosen()).toEqual([
    ['reading', null],
    ['reading', null],
  ])

  // The authors are put in place of each book's own.
  await edit.getByRole('checkbox', { name: '著者' }).check()
  await edit.getByLabel('著者名 1').fill('共著 太郎')
  await edit.getByRole('button', { name: '著者を追加' }).click()
  await edit.getByLabel('著者名 2').fill('訳 花子')
  await edit.getByLabel('著者 2 の役割').selectOption('訳者')
  await edit.getByRole('button', { name: '2冊に1項目を適用' }).click()
  await expect(edit.getByRole('status')).toHaveText(
    '2冊を更新しました（著者：共著 太郎、訳 花子（訳者））。',
  )
  for (const id of [ids[1], ids[3]])
    expect((await library.book(id))?.authors).toEqual([
      { name: '共著 太郎', role: '著者' },
      { name: '訳 花子', role: '訳者' },
    ])

  await edit.getByRole('button', { name: '閉じる' }).click()
  await expect(edit).toBeHidden()
  await page.getByRole('button', { name: '選択を解除' }).click()
  await expect(bar).toHaveCount(0)
  await expect(page.getByRole('button', { name: '選択を解除' })).toBeDisabled()
  await cards.nth(0).click({ position: { x: 200, y: 100 } })
  await expect(page).toHaveURL(pageOf(ids[1]))
})

test('a series or every shown book is chosen at once', async ({
  page,
  owner,
  library,
}) => {
  const ids = await enter(
    page,
    owner,
    library,
    '/old/library?layout=table&group=series',
  )
  await expect(page.getByTestId('series-row')).toHaveCount(1, {
    timeout: 20_000,
  })
  await page.getByRole('checkbox', { name: 'シリーズAの35冊を選択' }).check()
  const bar = page.getByTestId('bulk-bar')
  await expect(bar.getByTestId('selected-count')).toHaveText('35冊を選択中')
  const all = page.getByRole('checkbox', { name: '表示中の70冊をすべて選択' })
  await all.check()
  await expect(bar.getByTestId('selected-count')).toHaveText('70冊を選択中')
  await all.uncheck()
  await expect(bar).toHaveCount(0)
})

test('a window scrolls only inside, and closes from outside it', async ({
  page,
  owner,
  library,
}) => {
  await page.setViewportSize({ width: 390, height: 800 })
  const ids = await enter(page, owner, library, '/old/library')
  await expect(page.getByTestId('cover-grid')).toBeVisible({ timeout: 20_000 })
  await openFilters(page)
  const dialog = filters(page)
  await expect(dialog).toBeVisible()
  // One scrollbar: the window's body. The window and the page stay put.
  const sizes = await dialog.evaluate((element) => ({
    window: element.scrollHeight - element.clientHeight,
    page: getComputedStyle(document.documentElement).overflow,
  }))
  expect(sizes).toEqual({ window: 0, page: 'hidden' })
  await expect(dialog.getByRole('button', { name: '閉じる' })).toBeInViewport()

  // A click outside the window closes it, and the page scrolls again.
  await page.waitForTimeout(500)
  await page.mouse.click(195, 20)
  await expect(dialog).toBeHidden()
  expect(
    await page.evaluate(
      () => getComputedStyle(document.documentElement).overflow,
    ),
  ).not.toBe('hidden')
})

test('windows close from their own button, never from a second press', async ({
  page,
  owner,
  library,
}) => {
  const ids = await enter(page, owner, library, '/old/library?layout=card')
  await expect(page.getByTestId('book-list').locator('article')).toHaveCount(
    30,
    { timeout: 20_000 },
  )

  // A double press on the opener lands on the open window, not through it,
  // and a click outside right after opening does not close it either.
  await page.getByRole('button', { name: '絞り込み', exact: true }).dblclick()
  await page.mouse.click(5, 5)
  await expect(filters(page)).toBeVisible()
  await closeDialog(page)
  await expect(filters(page)).toBeHidden()

  // A chosen option stays chosen when pressed again.
  const perBook = page.getByRole('radio', { name: '1冊ずつ' })
  await perBook.dblclick()
  await expect(perBook).toBeChecked()
  await page.getByRole('radio', { name: 'シリーズごと' }).click()
  await expect(perBook).not.toBeChecked()
  // A radio group: the arrow keys move the choice.
  await page.getByRole('radio', { name: 'シリーズごと' }).press('ArrowRight')
  await expect(perBook).toBeChecked()
  await expect(perBook).toBeFocused()
  await expect(page).toHaveURL(/group=book/)
})

test('emptying a setting on chosen books asks first', async ({
  page,
  owner,
  library,
}) => {
  const ids = await enter(page, owner, library, '/old/library?layout=card', [
    book(1, { publisher: '出版社' }),
  ])
  await page.getByRole('checkbox', { name: '本 01を選択' }).check({
    timeout: 20_000,
  })
  await page
    .getByTestId('bulk-bar')
    .getByRole('button', { name: 'まとめて設定' })
    .click()
  const edit = page.getByRole('dialog', { name: 'まとめて設定' })
  await edit.getByRole('checkbox', { name: '出版社' }).check()
  const confirm = page.getByRole('dialog', { name: '空にしますか？' })
  await edit.getByRole('button', { name: '1冊に1項目を適用' }).click()
  await expect(confirm).toContainText('1冊の出版社を空にします。')
  await confirm.getByRole('button', { name: '閉じる' }).click()
  await expect(confirm).toBeHidden()
  expect((await library.book(ids[0]))?.publisher).toBe('出版社')
  await edit.getByRole('button', { name: '1冊に1項目を適用' }).click()
  await confirm.getByRole('button', { name: '空にして適用' }).click()
  await expect(edit.getByRole('status')).toHaveText(
    '1冊を更新しました（出版社：空）。',
  )
  expect((await library.book(ids[0]))?.publisher).toBeNull()
})

test('the cover filter finds covers still to be checked', async ({
  page,
  owner,
  library,
}) => {
  const ids = await library.addAll([
    book(1, {
      coverImageUrl:
        'https://images-na.ssl-images-amazon.com/images/P/4088838246.09.LZZZZZZZ.jpg',
    }),
    book(2, {
      coverImageUrl:
        'https://books.google.com/books/content?id=x&printsec=frontcover&img=1',
    }),
    book(3),
    book(4, { coverImageUrl: 'https://cover.openbd.jp/9784041099124.jpg' }),
  ])
  // openBD's cover, judged good by hand.
  await library.edit(ids[3], { coverApproved: true })
  await owner.enter(page, '/old/library?layout=table')
  await openFilters(page)
  const cover = filters(page).getByRole('group', { name: '書影' })
  await cover.getByLabel('要確認').check()
  await cover.getByLabel('なし').check()
  await expect(page).toHaveURL(/cover=/)
  const rows = page.getByTestId('book-table').locator('tbody tr')
  await expect(rows).toHaveCount(2)
  await expect(rows.filter({ hasText: '本 02' })).toHaveCount(1)
  await expect(rows.filter({ hasText: '本 03' })).toHaveCount(1)
  await cover.getByLabel('要確認').uncheck()
  await cover.getByLabel('なし').uncheck()
  await cover.getByLabel('良い書影').check()
  await expect(rows).toHaveCount(2)
  await expect(rows.filter({ hasText: '本 04' })).toHaveCount(1)
})

test('coming back shows the list again and keeps the choice', async ({
  page,
  owner,
  library,
}) => {
  const ids = await enter(
    page,
    owner,
    library,
    '/old/library?layout=card&group=book',
  )
  const cards = page.getByTestId('book-list').locator('article')
  await expect(cards).toHaveCount(30, { timeout: 20_000 })
  await page.getByRole('checkbox', { name: '本 01を選択' }).check()

  // Another page in the same tab, then back: the books are read again
  // (nothing of them is kept in the browser), and the choice is kept.
  await page.goto('data:text/html,<p>another page</p>')
  await page.goBack()
  await expect(cards).toHaveCount(30)
  await expect(
    page.getByTestId('bulk-bar').getByTestId('selected-count'),
  ).toHaveText('1冊を選択中')
})

test('suggestions come from the list, with nothing asked of the server', async ({
  page,
  owner,
  library,
}) => {
  const asked: string[] = []
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname
    if (path.startsWith('/api/v1/books/')) asked.push(path)
  })
  const ids = await enter(page, owner, library, '/old/library')
  await expect(page.getByTestId('cover-grid')).toBeVisible({ timeout: 20_000 })
  await page.getByTestId('cover-grid').getByRole('link').first().click()
  await expect(page).toHaveURL(/\/old\/library\/[\w-]{22}$/)
  await page.waitForTimeout(500)
  expect(asked).toEqual([])
})

test('waiting shows a turning circle beside what is awaited', async ({
  page,
  owner,
  library,
}) => {
  await enter(page, owner, library, '/old/library', [book(1)])
  await expect(page.getByText('本 01').first()).toBeVisible()
  const release = await holdReads(page)
  await page.goto('data:text/html,<p>another page</p>')
  await page.goto('/old/library')
  const waiting = page
    .getByRole('status')
    .filter({ hasText: '蔵書を読み込み中…' })
  await expect(waiting).toBeVisible({ timeout: 20_000 })
  await expect(waiting.locator('svg.animate-spin')).toHaveCount(1)
  release()
  await expect(waiting).toHaveCount(0)
})

test('the Amazon page filter finds links to another product', async ({
  page,
  owner,
  library,
}) => {
  await enter(page, owner, library, '/old/library?layout=table', [
    book(1, {
      isbn: '9784088850764',
      amazonProductUrl: 'https://www.amazon.co.jp/dp/4088850769/',
    }),
    book(2, {
      isbn: '9784088850771',
      amazonProductUrl: 'https://www.amazon.co.jp/dp/B0GLL2LF5D/',
    }),
    book(3),
  ])
  await openFilters(page)
  await filters(page)
    .getByRole('group', { name: 'Amazon販売ページ' })
    .getByLabel('別の商品')
    .check()
  const rows = page.getByTestId('book-table').locator('tbody tr')
  await expect(rows).toHaveCount(1)
  await expect(rows.first()).toContainText('本 02')
})

test('nothing of the books is kept in the browser, and signing out hides them', async ({
  page,
  owner,
  library,
}) => {
  await enter(page, owner, library, '/old/library?layout=card')
  await expect(page.getByTestId('book-list').locator('article')).toHaveCount(
    30,
    { timeout: 20_000 },
  )
  // The books are decrypted in memory only: no copy of them is stored.
  const stored = await page.evaluate(() =>
    JSON.stringify({ ...localStorage, ...sessionStorage }),
  )
  expect(stored).not.toContain('本 01')

  // Signed out: the check answers with no session, and the books go.
  await page.route('**/api/auth/get-session*', (route) =>
    route.fulfill({ json: null }),
  )
  await page.reload()
  await expect(page.getByText('ログインが必要です')).toBeVisible()
  await expect(page.getByText('本 01')).toHaveCount(0)
})

test('each user keeps how the lists open, books and magazines apart', async ({
  page,
  owner,
  library,
}) => {
  await enter(page, owner, library, '/old/library', [book(1), book(2), book(3)])
  // Until chosen: one by one, as covers, in series order.
  await expect(page.getByRole('radio', { name: '1冊ずつ' })).toBeChecked()
  await expect(page.getByRole('radio', { name: '書影' })).toBeChecked()
  await expect(page.getByLabel('並び順')).toHaveValue('series')
  const keep = page.getByRole('button', { name: '今の表示を既定にする' })
  await expect(keep).toBeDisabled()

  await page.getByLabel('並び順').selectOption('title')
  await page.getByRole('radio', { name: 'シリーズごと' }).click()
  await page.getByRole('radio', { name: '表', exact: true }).click()
  await expect(keep).toBeEnabled()
  await keep.click()
  await expect(page.getByText('既定にしました。')).toBeVisible()
  await expect(keep).toBeDisabled()
  // Now the defaults, the address no longer names them.
  await expect(page).not.toHaveURL(/sort=|group=|layout=/)

  // Kept with the account: the list opens that way again.
  await page.goto('/old/library')
  await expect(page.getByLabel('並び順')).toHaveValue('title')
  await expect(page.getByRole('radio', { name: 'シリーズごと' })).toBeChecked()
  await expect(
    page.getByRole('radio', { name: '表', exact: true }),
  ).toBeChecked()
  // The address still wins over them.
  await page.goto('/old/library?layout=card')
  await expect(page.getByRole('radio', { name: 'カード' })).toBeChecked()

  // The settings page shows them, and the magazines keep their own.
  await page.goto('/old/settings/library')
  const books = page.getByRole('region', { name: '本' })
  const magazines = page.getByRole('region', { name: '雑誌' })
  await expect(books.getByLabel('並び順')).toHaveValue('title')
  await expect(
    books.getByRole('radio', { name: '表', exact: true }),
  ).toBeChecked()
  await expect(magazines.getByRole('radio', { name: '書影' })).toBeChecked()
  await magazines.getByRole('radio', { name: 'カード' }).click()
  await expect(magazines.getByText('保存しました。')).toBeVisible()
  await page.reload()
  await expect(
    page
      .getByRole('region', { name: '雑誌' })
      .getByRole('radio', { name: 'カード' }),
  ).toBeChecked()
  await expect(
    page
      .getByRole('region', { name: '本' })
      .getByRole('radio', { name: '表', exact: true }),
  ).toBeChecked()
})
