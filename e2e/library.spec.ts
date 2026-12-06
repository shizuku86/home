import { expect, test } from '@playwright/test'

test('library keeps its list when returning while refresh is delayed', async ({
  page,
}) => {
  await page.route('**/api/auth/get-session*', (route) =>
    route.fulfill({
      json: {
        user: {
          id: 'library-user',
          name: 'Test',
          email: 'test@example.invalid',
        },
        session: {
          id: 'library-session',
          userId: 'library-user',
          expiresAt: '2099-01-01T00:00:00Z',
        },
      },
    }),
  )
  await page.route('**/api/v1/**', (route) => route.fulfill({ json: [] }))
  let reads = 0
  let release!: () => void
  const refresh = new Promise<void>((resolve) => {
    release = resolve
  })
  const book = {
    id: 'book',
    title: '保持される蔵書',
    language: 'ja',
    tags: [],
    authors: [],
    copies: [],
  }
  await page.route('**/api/v1/books', async (route) => {
    reads++
    if (reads > 1) await refresh
    await route.fulfill({
      json: [{ ...book, title: reads > 1 ? '更新された蔵書' : book.title }],
    })
  })
  await page.goto('/library')
  await expect(page.getByRole('heading', { name: book.title })).toBeVisible()
  const navigation = page.getByRole('navigation', {
    name: 'メインナビゲーション',
  })
  await navigation
    .getByRole('link', { name: '食事・自炊', exact: true })
    .click()
  await expect(page).toHaveURL(/\/meals$/)
  // Left only once the other page is on screen: clicked back before it
  // renders, the library never unmounts and has no reason to read again.
  await expect(
    page.getByRole('heading', { name: '食事・自炊記録' }),
  ).toBeVisible()
  await navigation.getByRole('link', { name: '蔵書', exact: true }).click()
  // Read again on return (a slow machine may read once more).
  await expect.poll(() => reads).toBeGreaterThanOrEqual(2)
  await expect(page.getByRole('heading', { name: book.title })).toBeVisible()
  release()
  await expect(
    page.getByRole('heading', { name: '更新された蔵書' }),
  ).toBeVisible()
})

test('library registration only asks for the essentials after a lookup', async ({
  page,
}) => {
  const pageErrors: string[] = []
  page.on('pageerror', (error) => pageErrors.push(error.message))
  await page.route('**/api/auth/get-session*', (route) =>
    route.fulfill({
      json: {
        user: {
          id: 'library-user',
          name: 'Test',
          email: 'test@example.invalid',
        },
        session: {
          id: 'library-session',
          userId: 'library-user',
          expiresAt: '2099-01-01T00:00:00Z',
        },
      },
    }),
  )
  await page.route('**/api/v1/**', (route) => route.fulfill({ json: [] }))
  await page.route('**/api/v1/books/lookup?*', (route) =>
    route.fulfill({
      json: {
        isbn13: '9784101010014',
        title: '吾輩は猫である',
        subtitle: null,
        publisher: '新潮社',
        publishedDate: '2003-06',
        description: null,
        coverImageUrl: null,
        metadataSource: 'openbd',
        metadataSourceId: '9784101010014',
        amazonUrl: 'https://www.amazon.co.jp/s?k=9784101010014',
        amazonProductUrl: 'https://www.amazon.co.jp/dp/4101010013/',
        authors: [
          { name: '夏目漱石', role: '著者' },
          { name: '鈴木一郎', role: '訳者' },
        ],
        seriesName: '漱石作品集',
        volumeNumber: null,
        seriesSuggestedBy: 'catalog',
        labelName: '新潮文庫',
        labelNumber: 'な-1-1',
        genre: 'novel',
        classification: { cCode: null, ndc: ['913.6'], labels: ['新潮文庫'] },
      },
    }),
  )
  let lookupUrl = ''
  page.on('request', (request) => {
    if (request.url().includes('/books/lookup?')) lookupUrl = request.url()
  })
  let posted: Record<string, unknown> | undefined
  let listReads = 0
  const shelved = {
    id: 'shelved',
    isbn13: null,
    title: 'すでにある本',
    publisher: null,
    coverImageUrl: null,
    amazonUrl: null,
    amazonProductUrl: null,
    seriesName: null,
    volumeNumber: null,
    language: 'ja',
    tags: [],
    edition: null,
    authors: [],
    copies: [],
    readingStatus: 'finished',
    genres: ['novel'],
    rating: 4,
  }
  await page.route('**/api/v1/books', async (route) => {
    if (route.request().method() === 'POST') {
      posted = route.request().postDataJSON()
      await route.fulfill({ status: 201, json: {} })
      return
    }
    // The read after registering is slow, so the list must stay meanwhile.
    listReads += 1
    if (listReads > 1) await new Promise((resolve) => setTimeout(resolve, 1500))
    await route.fulfill({ json: [shelved] })
  })

  await page.goto('/library?sort=rating&layout=table')
  const isbn = page.getByLabel('ISBN・価格コードを読み取る')
  await isbn.fill('9784101010014')
  await isbn.press('Enter')
  await expect(page.getByLabel('タイトル *', { exact: true })).toHaveValue(
    '吾輩は猫である',
  )
  await expect(isbn).toBeFocused()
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
  // Suggested series fields sit with the essentials and are labelled.
  await expect(page.getByLabel('シリーズ（任意）')).toHaveValue('漱石作品集')
  await expect(page.getByLabel('巻数・巻名（任意）')).toHaveValue('')
  // The catalog's label fills its own field, not the series.
  await expect(page.getByLabel('レーベル（任意）')).toHaveValue('新潮文庫')
  await expect(page.getByLabel('レーベル番号（任意）')).toHaveValue('な-1-1')
  await expect(page.getByTestId('series-source-note')).toContainText(
    '書誌データから自動で入力しました',
  )
  expect(new URL(lookupUrl).searchParams.has('priceCode')).toBe(false)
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
  // The list keeps its sort and layout and stays on screen while it reloads.
  await expect(page).toHaveURL(/sort=rating/)
  await expect(page.getByTestId('book-table')).toBeVisible()
  await expect(page.getByText('蔵書を読み込み中…')).toHaveCount(0)
  expect(posted).toMatchObject({
    title: '吾輩は猫である',
    readingStatus: 'finished',
    genres: ['novel', 'light_novel'],
    locationName: 'リビングの本棚',
    seriesName: '漱石作品集',
    label: '新潮文庫',
    labelNumber: 'な-1-1',
    amazonProductUrl: 'https://www.amazon.co.jp/dp/4101010013/',
    authors: [
      { name: '夏目漱石', role: '著者' },
      { name: '山田花子', role: 'イラスト' },
    ],
  })
  expect(posted).not.toHaveProperty('edition')
  expect(pageErrors).toEqual([])
})

test('a barcode reader can scan the ISBN and price code back to back', async ({
  page,
}) => {
  await page.route('**/api/auth/get-session*', (route) =>
    route.fulfill({
      json: {
        user: { id: 'u', name: 'Test', email: 'test@example.invalid' },
        session: { id: 's', userId: 'u', expiresAt: '2099-01-01T00:00:00Z' },
      },
    }),
  )
  await page.route('**/api/v1/**', (route) => route.fulfill({ json: [] }))
  let lookups = 0
  let lookupUrl = ''
  let release!: () => void
  const slowLookup = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/api/v1/books/lookup?*', async (route) => {
    lookups++
    lookupUrl = route.request().url()
    await slowLookup
    await route.fulfill({
      json: {
        isbn13: '9784098540877',
        title: 'ミハルの戦場',
        subtitle: null,
        publisher: '小学館',
        publishedDate: '2023-01',
        description: null,
        coverImageUrl: null,
        metadataSource: 'openbd',
        metadataSourceId: '9784098540877',
        amazonUrl: 'https://www.amazon.co.jp/s?k=9784098540877',
        amazonProductUrl: 'https://www.amazon.co.jp/dp/4098540874/',
        authors: [],
        seriesName: 'ミハルの戦場',
        volumeNumber: '1',
        seriesSuggestedBy: 'catalog',
        genre: null,
        classification: { cCode: null, ndc: [], labels: [] },
      },
    })
  })

  await page.goto('/library')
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
    'ミハルの戦場',
  )
  expect(lookups).toBe(1)
  expect(new URL(lookupUrl).searchParams.get('isbn')).toBe('9784098540877')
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

test('library cover preview opens full size and closes', async ({ page }) => {
  // 1x1 PNG so the test does not depend on an external image host.
  const cover =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='
  await page.route('**/api/auth/get-session*', (route) =>
    route.fulfill({
      json: {
        user: { id: 'u', name: 'Test', email: 'test@example.invalid' },
        session: { id: 's', userId: 'u', expiresAt: '2099-01-01T00:00:00Z' },
      },
    }),
  )
  await page.route('**/api/v1/**', (route) => route.fulfill({ json: [] }))
  await page.route('**/api/v1/books/lookup?*', (route) =>
    route.fulfill({
      json: {
        isbn13: '9784101010014',
        title: '吾輩は猫である',
        subtitle: null,
        publisher: '新潮社',
        publishedDate: '2003-06',
        description: null,
        coverImageUrl: cover,
        metadataSource: 'openbd',
        metadataSourceId: '9784101010014',
        amazonUrl: 'https://www.amazon.co.jp/s?k=9784101010014',
        amazonProductUrl: null,
        authors: [{ name: '夏目漱石', role: '著者' }],
        seriesName: null,
        volumeNumber: null,
        seriesSuggestedBy: null,
      },
    }),
  )
  await page.goto('/library')
  const isbn = page.getByLabel('ISBN・価格コードを読み取る')
  await isbn.fill('9784101010014')
  await isbn.press('Enter')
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

for (const failure of [400, 409, 500, 'network'] as const) {
  test(`library retains input after ${failure} and focuses ISBN after successful retries`, async ({
    page,
  }) => {
    await page.route('**/api/auth/get-session*', (route) =>
      route.fulfill({
        json: {
          user: {
            id: 'library-user',
            name: 'Test',
            email: 'test@example.invalid',
          },
          session: {
            id: 'library-session',
            userId: 'library-user',
            expiresAt: '2099-01-01T00:00:00Z',
          },
        },
      }),
    )
    await page.route('**/api/v1/**', (route) => route.fulfill({ json: [] }))
    await page.route('**/api/v1/books/lookup?*', (route) =>
      route.fulfill({ status: 404, json: {} }),
    )
    let attempts = 0
    let release!: () => void
    const refresh = new Promise<void>((resolve) => {
      release = resolve
    })
    await page.route('**/api/v1/books', async (route) => {
      if (route.request().method() === 'POST') {
        attempts++
        if (attempts === 1) {
          if (failure === 'network') await route.abort()
          else await route.fulfill({ status: failure, json: {} })
          return
        }
        await route.fulfill({ status: 201, json: {} })
        return
      }
      if (attempts > 1) await refresh
      await route.fulfill({ json: [] })
    })
    await page.goto('/library')
    const isbn = page.getByLabel('ISBN・価格コードを読み取る')
    const title = page.getByLabel('タイトル *', { exact: true })
    const priceCode = page.getByLabel('価格コード（任意）')
    const submit = page.getByRole('button', { name: '蔵書に登録', exact: true })
    await isbn.fill('9784101010014')
    await isbn.press('Enter')
    // The scan field stays ready for the next barcode.
    await expect(title).toBeVisible()
    await expect(isbn).toBeFocused()
    await expect(isbn).toHaveValue('')
    await priceCode.fill('1920195004009')
    await title.fill('連続登録する本')
    await submit.click()
    await expect(submit).toBeEnabled()
    await expect(page.getByLabel('ISBN *', { exact: true })).toHaveValue(
      '9784101010014',
    )
    await expect(title).toHaveValue('連続登録する本')
    await expect(priceCode).toHaveValue('1920195004009')
    await expect(isbn).not.toBeFocused()

    await submit.click()
    await expect(isbn).toBeFocused()
    await expect(isbn).toHaveValue('')
    await expect(title).toHaveCount(0)
    await expect(
      page.getByRole('status').filter({ hasText: '蔵書に登録しました。' }),
    ).toBeVisible()
    // Focus returns while the list refresh is pending, and the list stays on
    // screen instead of being replaced by a loading message.
    await expect(
      page.getByRole('status').filter({ hasText: '蔵書を読み込み中…' }),
    ).toHaveCount(0)
    release()
    await isbn.fill('9784101010021')
    await isbn.press('Enter')
    await expect(title).toBeVisible()
    await expect(isbn).toBeFocused()
    await expect(priceCode).toHaveValue('')
    await expect(title).toHaveValue('')
    await title.fill('次の本')
    await submit.click()
    await expect(isbn).toBeFocused()
    await expect(isbn).toHaveValue('')
    await expect(title).toHaveCount(0)
  })
}

const detailCases = (['list', 'direct', 'legacy'] as const).flatMap((entry) =>
  [undefined, null, 0].map((price) => ({ entry, price })),
)
for (const { entry, price } of detailCases) {
  test(`library detail supports editing and refreshes the cached list from ${entry} with price ${price}`, async ({
    page,
  }) => {
    const pageErrors: string[] = []
    page.on('pageerror', (error) => pageErrors.push(error.message))
    await page.route('**/api/auth/get-session*', (route) =>
      route.fulfill({
        json: {
          user: {
            id: 'library-user',
            name: 'Test',
            email: 'test@example.invalid',
          },
          session: {
            id: 'library-session',
            userId: 'library-user',
            expiresAt: '2099-01-01T00:00:00Z',
          },
        },
      }),
    )
    await page.route('**/api/v1/**', (route) => route.fulfill({ json: [] }))
    let book = {
      id: '12345678-1234-4234-9234-123456789abc',
      isbn13: '9784101010014',
      priceCode: null,
      cCode: null,
      listPriceExTax: price,
      seriesName: null,
      volumeNumber: null,
      edition: null,
      subtitle: null,
      publisher: null,
      publishedDate: null,
      description: null,
      coverImageUrl: null,
      amazonUrl: null,
      amazonProductUrl: null,
      title: '編集前の蔵書',
      language: 'ja',
      tags: ['小説'],
      authors: [{ name: '著者', role: '著者' }],
      copies: [
        {
          id: 'copy',
          format: 'paper',
          quantity: 1,
          status: 'owned',
          acquisitionCondition: 'unknown',
          purchasePrice: price,
          locationName: null,
          acquiredDate: null,
          notes: null,
        },
      ],
    }
    await page.route('**/api/v1/books', (route) =>
      route.fulfill({ json: [book] }),
    )
    let deleted = false
    let deleteAttempts = 0
    let attempts = 0
    await page.route(
      '**/api/v1/books/12345678-1234-4234-9234-123456789abc',
      async (route) => {
        if (route.request().method() === 'DELETE') {
          // The first try fails slowly, so Esc can be pressed meanwhile.
          if (++deleteAttempts === 1) {
            await new Promise((resolve) => setTimeout(resolve, 800))
            await route.fulfill({ status: 500, json: {} })
            return
          }
          deleted = true
          await route.fulfill({ status: 204 })
          return
        }
        if (route.request().method() === 'PATCH') {
          attempts++
          if (attempts === 1) {
            await route.fulfill({ status: 500, json: {} })
            return
          }
          const input = route.request().postDataJSON()
          expect(input.isbn).toBe(book.isbn13)
          expect(input.tags).toEqual(['小説'])
          expect(input.authors).toEqual(book.authors)
          // An untouched price is not sent.
          expect(input).not.toHaveProperty('purchasePrice')
          book = { ...book, title: input.title }
        }
        await route.fulfill({ json: book })
      },
    )

    if (entry === 'list') {
      await page.goto('/library')
      await page.getByRole('link', { name: book.title }).click()
    } else {
      await page.goto(
        `/library/${entry === 'legacy' ? book.id : 'EjRWeBI0QjSSNBI0VniavA'}`,
      )
    }
    await expect(page).toHaveURL(
      entry === 'legacy'
        ? /\/library\/12345678-1234-4234-9234-123456789abc$/
        : /\/library\/EjRWeBI0QjSSNBI0VniavA$/,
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
    await page.getByRole('link', { name: '蔵書へ戻る' }).click()
    await expect(page).toHaveURL(/\/library$/)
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
    await confirm.getByRole('button', { name: '削除する' }).click()
    // Esc while deleting keeps the window, which then shows the failure.
    await page.keyboard.press('Escape')
    await expect(confirm.getByRole('alert')).toHaveText(
      '削除できませんでした。',
    )
    await expect(confirm).toBeVisible()
    await confirm.getByRole('button', { name: '削除する' }).click()
    await expect(page).toHaveURL(/\/library$/)
    expect(deleted).toBe(true)
    expect(pageErrors).toEqual([])
  })
}

test('series authors and old 191 price codes are reused', async ({ page }) => {
  await page.route('**/api/auth/get-session*', (route) =>
    route.fulfill({
      json: {
        user: { id: 'u', name: 'Test', email: 'test@example.invalid' },
        session: { id: 's', userId: 'u', expiresAt: '2099-01-01T00:00:00Z' },
      },
    }),
  )
  await page.route('**/api/v1/**', (route) => route.fulfill({ json: [] }))
  // The series is known from a volume already in the list.
  await page.route('**/api/v1/books', (route) =>
    route.fulfill({
      json: [
        {
          id: 'volume-1',
          title: '葬送のフリーレン 1',
          seriesName: '葬送のフリーレン',
          language: 'ja',
          tags: [],
          authors: [],
          copies: [],
        },
      ],
    }),
  )
  await page.route('**/api/v1/books/series/authors?*', (route) =>
    route.fulfill({
      json: [
        { name: '山田鐘人', role: '原作' },
        { name: 'アベツカサ', role: '漫画' },
      ],
    }),
  )
  await page.route('**/api/v1/books/lookup?*', (route) =>
    route.fulfill({
      json: {
        isbn13: '9784091294264',
        title: '葬送のフリーレン 2',
        subtitle: null,
        publisher: '小学館',
        publishedDate: '2020-12',
        description: null,
        coverImageUrl: null,
        metadataSource: 'openbd',
        metadataSourceId: '9784091294264',
        amazonUrl: 'https://www.amazon.co.jp/s?k=9784091294264',
        amazonProductUrl: null,
        authors: [{ name: '山田鐘人', role: '著者' }],
        authorsFromSeries: false,
        seriesName: '葬送のフリーレン',
        volumeNumber: '2',
        seriesSuggestedBy: 'catalog',
        genre: 'manga',
        classification: { cCode: null, ndc: [], labels: [] },
      },
    }),
  )

  await page.goto('/library')
  const scan = page.getByLabel('ISBN・価格コードを読み取る')
  await scan.fill('9784091294264')
  await scan.press('Enter')
  await expect(page.getByLabel('著者名 1')).toHaveValue('山田鐘人')
  // An author edited by hand comes back if the inherited ones are dropped.
  await page.getByLabel('著者名 1').fill('山田鐘人（手入力）')
  await page.getByRole('button', { name: '前の巻の著者を使う' }).click()
  await expect(page.getByLabel('著者 1 の役割')).toHaveValue('原作')
  await expect(page.getByLabel('著者名 2')).toHaveValue('アベツカサ')
  await expect(page.getByLabel('著者 2 の役割')).toHaveValue('漫画')
  await expect(page.getByTestId('authors-from-series')).toBeVisible()

  // Switching to another series drops the inherited authors.
  await page.getByLabel('シリーズ（任意）').fill('別のシリーズ')
  await expect(page.getByTestId('authors-from-series')).toHaveCount(0)
  await expect(page.getByLabel('著者名 1')).toHaveValue('山田鐘人（手入力）')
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

test('a late series author response does not overwrite a changed form', async ({
  page,
}) => {
  await page.route('**/api/auth/get-session*', (route) =>
    route.fulfill({
      json: {
        user: { id: 'u', name: 'Test', email: 'test@example.invalid' },
        session: { id: 's', userId: 'u', expiresAt: '2099-01-01T00:00:00Z' },
      },
    }),
  )
  await page.route('**/api/v1/**', (route) => route.fulfill({ json: [] }))
  // The series is known from a volume already in the list.
  await page.route('**/api/v1/books', (route) =>
    route.fulfill({
      json: [
        {
          id: 'volume-1',
          title: '葬送のフリーレン 1',
          seriesName: '葬送のフリーレン',
          language: 'ja',
          tags: [],
          authors: [],
          copies: [],
        },
      ],
    }),
  )
  let release!: () => void
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/api/v1/books/series/authors?*', async (route) => {
    await held
    await route.fulfill({ json: [{ name: '別シリーズの著者', role: '原作' }] })
  })

  await page.route('**/api/v1/books/lookup?*', (route) =>
    route.fulfill({ status: 404, json: { error: 'Not found' } }),
  )

  await page.goto('/library')
  const scan = page.getByLabel('ISBN・価格コードを読み取る')
  await scan.fill('9784091294264')
  await scan.press('Enter')
  await page.getByLabel('シリーズ（任意）').fill('葬送のフリーレン')
  await page.getByRole('button', { name: '著者を追加' }).click()
  await page.getByLabel('著者名 1').fill('手入力の著者')
  const request = page.waitForRequest('**/api/v1/books/series/authors?*')
  await page.getByRole('button', { name: '前の巻の著者を使う' }).click()
  await request
  await page.getByLabel('シリーズ（任意）').fill('別のシリーズ')
  release()
  await page.waitForTimeout(300)
  await expect(page.getByLabel('著者名 1')).toHaveValue('手入力の著者')
  await expect(page.getByTestId('authors-from-series')).toHaveCount(0)
})
