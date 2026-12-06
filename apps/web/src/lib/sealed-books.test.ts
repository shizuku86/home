import { beforeEach, describe, expect, it } from 'vitest'
import type { CatalogRecord } from '../../../shared/book-catalog'
import { createSealedBooks, sameBook } from './sealed-books'
import type { BookView, LibraryStore } from './sealed-books'

// The library's rules over an in-memory store with the encrypted store's
// versioning: each write names the version it replaces.

class Conflict extends Error {
  status = 409
}

function memoryStore() {
  const items = new Map<
    string,
    { version: bigint; state: number; json: string }
  >()
  let problems = {
    missing: [] as string[],
    mismatched: [] as string[],
    unlisted: [] as string[],
  }
  let writes = 0
  const store: LibraryStore = {
    readAudience: async () => ({
      items: [...items.entries()].map(([id, item]) => ({
        id,
        kind: 1,
        ...item,
      })),
      problems,
    }),
    writeItems: async (_audience, list) => {
      for (const w of list) {
        const current = items.get(w.id as string)
        if ((current?.version ?? 0n) !== w.expectedVersion)
          throw new Conflict('changed')
        if (current?.state === 2) throw new Conflict('deleted')
      }
      for (const w of list) {
        const version = (items.get(w.id as string)?.version ?? 0n) + 1n
        items.set(w.id as string, {
          version,
          state: w.json === undefined ? 2 : 1,
          json: w.json ?? '',
        })
      }
      writes++
      return list.map((w) => w.id as string)
    },
  }
  return {
    store,
    items,
    writes: () => writes,
    tamper: (next: typeof problems) => {
      problems = next
    },
  }
}

const ISBN = '9784088820453'
const OTHER_ISBN = '9784088820460'

let memory: ReturnType<typeof memoryStore>
let clock: number
let ids: number
let catalog: CatalogRecord | null

function library() {
  return createSealedBooks({
    store: memory.store,
    audienceId: 'audience',
    catalog: async () => catalog,
    now: () => clock,
    newId: () => `00000000-0000-4000-8000-${String(++ids).padStart(12, '0')}`,
  })
}

async function json<T>(
  books: ReturnType<typeof library>,
  method: string,
  path: string,
  body?: unknown,
) {
  const result = await books.request(method, path, body)
  return result as { status: number; json: T }
}

beforeEach(() => {
  memory = memoryStore()
  clock = Date.UTC(2026, 0, 1)
  ids = 0
  catalog = null
})

describe('the encrypted library', () => {
  it('creates books with the API’s defaults and refuses a second ISBN', async () => {
    const books = library()
    const created = await json<BookView>(books, 'POST', '', {
      isbn: '978-4-08-882045-3',
      title: '  ワンピース 1  ',
      priceCode: '1920179004601',
      locationName: '本棚',
      tags: ['漫画', '漫画', ' 少年 '],
    })
    expect(created.status).toBe(201)
    expect(created.json).toMatchObject({
      isbn13: ISBN,
      title: 'ワンピース 1',
      listPriceExTax: 460,
      locationName: '本棚',
      tags: ['少年', '漫画'],
      readingStatus: 'unread',
      language: 'ja',
    })
    // A new copy costs what the price code says.
    expect(created.json.copies[0]).toMatchObject({
      purchasePrice: 460,
      acquisitionCondition: 'new',
      locationId: '本棚',
    })
    expect(
      (await books.request('POST', '', { isbn: ISBN, title: 'x' })).status,
    ).toBe(409)
    expect(
      (await books.request('POST', '', { isbn: '123', title: 'x' })).status,
    ).toBe(400)
    // Only ciphertext would leave: here, the stored JSON is the item.
    expect(memory.items.size).toBe(1)
  })

  it('keeps magazine issues without an ISBN, each issue once', async () => {
    const books = library()
    const magazine = {
      code: '09971',
      jan: '4912099710165',
      year: 2026,
      issue: 1,
      week: null,
      extra: false,
    }
    const created = await json<BookView>(books, 'POST', '', {
      magazine,
      title: '雑誌 2026年1月号',
      seriesName: '雑誌',
      volumeNumber: '2026年1月号',
      publishedDate: '2026-01',
      listPriceExTax: 952,
    })
    expect(created.status).toBe(201)
    expect(created.json).toMatchObject({
      isbn13: null,
      magazine,
      seriesName: '雑誌',
      listPriceExTax: 952,
      publishedDate: '2026-01',
    })
    // A new copy costs the price on the add-on, as a book's price code.
    expect(created.json.copies[0]).toMatchObject({ purchasePrice: 952 })
    // The same issue again; a barcode that is not this 雑誌コード's.
    expect(
      (await books.request('POST', '', { magazine, title: 'x' })).status,
    ).toBe(409)
    expect(
      (
        await books.request('POST', '', {
          magazine: { ...magazine, code: '09972' },
          title: 'x',
        })
      ).status,
    ).toBe(400)
    // A barcode with another year or month than the one sent.
    for (const wrong of [{ year: 2027 }, { issue: 2 }, { extra: true }])
      expect(
        (
          await books.request('POST', '', {
            magazine: { ...magazine, ...wrong },
            title: 'x',
          })
        ).status,
      ).toBe(400)
    // The same issue typed in without its barcode.
    expect(
      (
        await books.request('POST', '', {
          magazine: { ...magazine, jan: null },
          title: 'x',
        })
      ).status,
    ).toBe(409)
    // An old barcode gives the year's last digit only: 2016 or 2026.
    const old = { code: '10097', jan: '4910100970164', issue: 1 }
    expect(
      (
        await books.request('POST', '', {
          magazine: { ...old, year: 2027 },
          title: 'x',
        })
      ).status,
    ).toBe(400)
    expect(
      (
        await books.request('POST', '', {
          magazine: { ...old, year: 2026 },
          title: 'x',
        })
      ).status,
    ).toBe(201)
    // Typed in without a barcode, and corrected later.
    const typed = await json<BookView>(books, 'POST', '', {
      magazine: { code: '09971', jan: null, year: 2016, issue: 2 },
      title: '雑誌 2016年2月号',
    })
    expect(typed.json.magazine).toEqual({
      code: '09971',
      jan: null,
      year: 2016,
      issue: 2,
      week: null,
      extra: false,
    })
    const fixed = await json<BookView>(books, 'PATCH', `/${typed.json.id}`, {
      magazine: { code: '09971', jan: null, year: 2026, issue: 2 },
    })
    expect(fixed.json.magazine?.year).toBe(2026)
    // The detail page sends an empty price code with every save: the price
    // from the add-on stays.
    const saved = await json<BookView>(books, 'PATCH', `/${created.json.id}`, {
      title: '雑誌 2026年1月号',
      priceCode: null,
    })
    expect(saved.json.listPriceExTax).toBe(952)
    expect(
      (
        await books.request('PATCH', `/${created.json.id}`, {
          priceCode: '1920179004601',
        })
      ).status,
    ).toBe(400)
    // A magazine takes no ISBN, and a book does not become a magazine.
    expect(
      (await books.request('PATCH', `/${typed.json.id}`, { isbn: ISBN }))
        .status,
    ).toBe(400)
    const book = await json<BookView>(books, 'POST', '', {
      isbn: ISBN,
      title: '本',
    })
    expect(book.json.magazine).toBeUndefined()
    expect(
      (await books.request('PATCH', `/${book.json.id}`, { magazine })).status,
    ).toBe(400)
  })

  it('patches only what is sent, as the API did', async () => {
    const books = library()
    const { json: book } = await json<BookView>(books, 'POST', '', {
      isbn: ISBN,
      title: '本',
      priceCode: '1920179004601',
      authors: [{ name: '尾田 栄一郎', role: '著' }],
      tags: ['a'],
    })
    clock += 1000
    const { json: updated } = await json<BookView>(
      books,
      'PATCH',
      `/${book.id}`,
      { priceCode: '1920179005004', locationName: '箱' },
    )
    // The copy kept the old code's price, so it follows the new one.
    expect(updated.copies[0]?.purchasePrice).toBe(500)
    expect(updated.authors).toEqual(book.authors)
    expect(updated.tags).toEqual(['a'])
    expect(updated.locationName).toBe('箱')
    expect(updated.updatedAt).not.toBe(book.updatedAt)
    expect(
      (await books.request('PATCH', `/${book.id}`, { rating: 4 })).status,
    ).toBe(400)
    expect(
      (await books.request('PATCH', '/missing', { title: 'x' })).status,
    ).toBe(404)
  })

  it('saves a reading note only over the note it was written on', async () => {
    const books = library()
    const { json: book } = await json<BookView>(books, 'POST', '', {
      isbn: ISBN,
      title: '本',
    })
    await books.request('PATCH', `/${book.id}`, {
      readingNote: 'first',
      readingNoteBase: null,
    })
    const stale = await books.request('PATCH', `/${book.id}`, {
      readingNote: 'second',
      readingNoteBase: null,
    })
    expect(stale).toEqual({
      status: 409,
      json: {
        error: 'The reading note was changed elsewhere',
        readingNote: 'first',
      },
    })
  })

  it('rates a series, and a new read manga volume takes its score', async () => {
    const books = library()
    const volume = (isbn: string, status: string) =>
      json<BookView>(books, 'POST', '', {
        isbn,
        title: '巻',
        seriesName: 'ワンピース',
        genres: ['manga'],
        readingStatus: status,
      })
    const { json: one } = await volume(ISBN, 'finished')
    const { json: two } = await volume(OTHER_ISBN, 'unread')
    const rated = await books.request(
      'PUT',
      `/series/${encodeURIComponent(one.seriesId as string)}/rating`,
      { rating: 4.2 },
    )
    expect(rated).toEqual({ status: 200, json: { updated: 1 } })
    const { json: read } = await json<BookView>(books, 'PATCH', `/${two.id}`, {
      readingStatus: 'finished',
    })
    expect(read.rating).toBe(4.2)
    expect((await json<unknown>(books, 'GET', '/series')).json).toEqual([
      { id: 'ワンピース', name: 'ワンピース' },
    ])
  })

  it('edits many books at once and lists names newest first', async () => {
    const books = library()
    const { json: a } = await json<BookView>(books, 'POST', '', {
      isbn: ISBN,
      title: 'A',
      tags: ['old'],
    })
    clock += 1
    const { json: b } = await json<BookView>(books, 'POST', '', {
      isbn: OTHER_ISBN,
      title: 'B',
    })
    const result = await books.request('POST', '/bulk', {
      ids: [a.id, b.id, 'gone'],
      changes: { addTags: ['new'], locationName: '棚', purchasePrice: 'none' },
    })
    expect(result).toEqual({ status: 200, json: { updated: 2 } })
    const { json: listed } = await json<BookView[]>(books, 'GET', '')
    // Both changed at once: the API's order then goes by ID.
    expect(listed.map((book) => book.tags)).toEqual([['new', 'old'], ['new']])
    expect(listed[0]?.copies[0]).toMatchObject({
      purchasePrice: null,
      priceStatus: 'none',
      locationName: '棚',
    })
    expect((await json<string[]>(books, 'GET', '/tags')).json).toEqual([
      'new',
      'old',
    ])
  })

  it('changes several settings of many books in one go', async () => {
    const books = library()
    const { json: a } = await json<BookView>(books, 'POST', '', {
      isbn: ISBN,
      title: 'A',
      tags: ['keep', 'drop'],
    })
    const result = await books.request('POST', '/bulk', {
      ids: [a.id],
      changes: {
        readingStatus: 'reading',
        removeTags: ['drop'],
        addTags: ['added'],
        genres: ['manga', 'nope'],
        language: 'en',
        visibility: 'public',
        seriesName: 'シリーズ',
      },
    })
    expect(result).toEqual({ status: 200, json: { updated: 1 } })
    const { json: changed } = await json<BookView>(books, 'GET', `/${a.id}`)
    expect(changed).toMatchObject({
      readingStatus: 'reading',
      tags: ['added', 'keep'],
      genres: ['manga'],
      language: 'en',
      visibility: 'public',
      seriesName: 'シリーズ',
    })
    for (const changes of [{ language: 'fr' }, { genres: 'manga' }])
      expect(
        (await books.request('POST', '/bulk', { ids: [a.id], changes })).status,
      ).toBe(400)
  })

  it('keeps a book private unless it is made public (4.9)', async () => {
    const books = library()
    const { json: a } = await json<BookView>(books, 'POST', '', {
      isbn: ISBN,
      title: 'A',
    })
    expect(a.visibility).toBe('private')
    const patched = await json<BookView>(books, 'PATCH', `/${a.id}`, {
      visibility: 'public',
    })
    expect(patched.json.visibility).toBe('public')
    expect(
      (await books.request('PATCH', `/${a.id}`, { visibility: 'all' })).status,
    ).toBe(400)

    // The added accounts it is shown on (A2-4): sorted, once each.
    const work = '11111111-1111-4111-8111-111111111111'
    const home = '22222222-2222-4222-8222-222222222222'
    expect(a.shownTo).toEqual([])
    const shown = await json<BookView>(books, 'PATCH', `/${a.id}`, {
      shownTo: [work, home, work],
    })
    expect(shown.json.shownTo).toEqual([work, home].sort())
    for (const bad of [[...'abcde'].map(() => work), ['main'], 'x', [1]])
      expect(
        (await books.request('PATCH', `/${a.id}`, { shownTo: bad })).status,
      ).toBe(400)
    const cleared = await json<BookView>(books, 'PATCH', `/${a.id}`, {
      shownTo: [],
    })
    expect(cleared.json.shownTo).toEqual([])

    // The default the owner chose applies to new books only.
    const withDefault = createSealedBooks({
      store: memory.store,
      audienceId: 'audience',
      catalog: async () => catalog,
      now: () => clock,
      newId: () => `id-${++ids}`,
      defaultVisibility: () => 'public',
    })
    const { json: b } = await json<BookView>(withDefault, 'POST', '', {
      isbn: OTHER_ISBN,
      title: 'B',
    })
    expect(b.visibility).toBe('public')
    expect(
      await withDefault.request('POST', '/bulk', {
        ids: [a.id, b.id],
        changes: { visibility: 'private' },
      }),
    ).toEqual({ status: 200, json: { updated: 2 } })
    const { json: listed } = await json<BookView[]>(withDefault, 'GET', '')
    expect(listed.map((book) => book.visibility)).toEqual([
      'private',
      'private',
    ])
    expect(
      (
        await withDefault.request('POST', '/bulk', {
          ids: [a.id],
          changes: { visibility: 'everyone' },
        })
      ).status,
    ).toBe(400)
  })

  it('reads a book stored before visibility existed as private', async () => {
    const books = library()
    const { json: a } = await json<BookView>(books, 'POST', '', {
      isbn: ISBN,
      title: 'A',
    })
    const item = memory.items.get(a.id)!
    const stored = JSON.parse(item.json) as Record<string, unknown>
    delete stored.visibility
    item.json = JSON.stringify(stored)
    const { json: again } = await json<BookView>(library(), 'GET', `/${a.id}`)
    expect(again.visibility).toBe('private')
  })

  it('deletes as a tombstone and frees the ISBN', async () => {
    const books = library()
    const { json: book } = await json<BookView>(books, 'POST', '', {
      isbn: ISBN,
      title: '本',
    })
    expect((await books.request('DELETE', `/${book.id}`)).status).toBe(204)
    expect(memory.items.get(book.id)?.state).toBe(2)
    expect((await books.request('GET', `/${book.id}`)).status).toBe(404)
    expect(
      (await books.request('POST', '', { isbn: ISBN, title: '本' })).status,
    ).toBe(201)
  })

  it('reads again and retries when another device wrote first', async () => {
    const books = library()
    const { json: book } = await json<BookView>(books, 'POST', '', {
      isbn: ISBN,
      title: '本',
    })
    // Another device adds a tag behind this tab's back.
    const elsewhere = library()
    await elsewhere.request('POST', `/${book.id}/tags`, { tags: ['other'] })
    const { json: updated } = await json<BookView>(
      books,
      'POST',
      `/${book.id}/tags`,
      { tags: ['mine'] },
    )
    expect(updated.tags).toEqual(['mine', 'other'])
  })

  it('refuses a library the server altered', async () => {
    memory.tamper({ missing: ['x'], mismatched: [], unlisted: [] })
    await expect(library().request('GET', '')).rejects.toThrow(/signed index/)
  })

  it('suggests a series from the user’s own library on lookup', async () => {
    const books = library()
    await books.request('POST', '', {
      isbn: ISBN,
      title: '作品名 第一巻',
      seriesName: '作品名',
      authors: [{ name: '尾田 栄一郎', role: '著' }],
    })
    catalog = {
      isbn13: OTHER_ISBN,
      title: '作品名 第二巻',
      subtitle: null,
      publisher: '集英社',
      publishedDate: null,
      description: null,
      coverImageUrl: null,
      metadataSource: 'openbd',
      metadataSourceId: OTHER_ISBN,
      amazonUrl: 'https://www.amazon.co.jp/dp/4088720024',
      amazonProductUrl: null,
      authors: [{ name: '尾田栄一郎', role: null }],
      seriesHints: [{ label: 'Cコード', value: '0979' }],
    }
    const { json: found } = await json<{
      seriesName: string | null
      authorsFromSeries: boolean
    }>(books, 'GET', `/lookup?isbn=${OTHER_ISBN}`)
    expect(found.seriesName).toBe('作品名')
    expect(found.authorsFromSeries).toBe(true)
  })
})

describe('moving the plaintext library', () => {
  // From the plaintext API, which has no visibility.
  const view = (id: string, isbn: string): BookView =>
    ({
      id,
      isbn13: isbn,
      priceCode: null,
      cCode: null,
      listPriceExTax: null,
      seriesId: 'series-uuid',
      seriesName: 'シリーズ',
      volumeNumber: '1',
      label: null,
      labelNumber: null,
      language: 'ja',
      tags: ['b', 'a'],
      edition: null,
      title: '本',
      subtitle: null,
      publisher: null,
      publishedDate: null,
      description: null,
      readingNote: '# メモ',
      coverImageUrl: 'https://example.invalid/c.jpg',
      coverApproved: true,
      metadataSource: 'manual',
      metadataSourceId: null,
      amazonUrl: null,
      amazonProductUrl: null,
      authors: [{ name: '著者', role: null }],
      copies: [
        {
          id: 'copy-1',
          format: 'paper',
          quantity: 1,
          status: 'owned',
          acquisitionCondition: 'new',
          purchasePrice: 500,
          priceStatus: null,
          locationId: 'location-uuid',
          locationName: '棚',
          acquiredDate: null,
          notes: null,
        },
      ],
      readingStatus: 'finished',
      genres: ['manga'],
      rating: 3.5,
      keptRating: 3.5,
      locationName: '棚',
      temporaryLocation: null,
      temporaryLocationAt: null,
      createdAt: '2025-01-01T00:00:00.000Z',
      updatedAt: '2025-02-01T00:00:00.000Z',
    }) as BookView

  it('keeps the score a 積読 book holds', async () => {
    const books = library()
    const unread = {
      ...view('00000000-0000-4000-8000-0000000000b1', ISBN),
      readingStatus: 'unread' as const,
      rating: null,
      keptRating: 4.5,
    }
    await books.importBooks([unread])
    const [back] = books.list()
    expect(back).toMatchObject({ rating: null, keptRating: 4.5 })
    expect(sameBook(unread, back)).toBe(true)
    expect(sameBook({ ...unread, keptRating: null }, back)).toBe(false)
  })

  it('drops books deleted before the move was run again', async () => {
    const books = library()
    const a = view('00000000-0000-4000-8000-0000000000c1', ISBN)
    const b = view('00000000-0000-4000-8000-0000000000c2', OTHER_ISBN)
    await books.importBooks([a, b])
    await books.importBooks([a])
    expect(books.list().map((book) => book.id)).toEqual([a.id])
    expect(memory.items.get(b.id)?.state).toBe(2)
  })

  it('keeps every book as it was, under the same ID, and resumes', async () => {
    const plain = [
      view('00000000-0000-4000-8000-0000000000a1', ISBN),
      view('00000000-0000-4000-8000-0000000000a2', OTHER_ISBN),
    ]
    const books = library()
    await books.importBooks(plain.slice(0, 1))
    const before = memory.writes()
    await books.importBooks(plain)
    // The first book was already there: only the second is written.
    expect(memory.writes()).toBe(before + 1)
    await books.reload()
    const back = books.list()
    expect(back).toHaveLength(2)
    for (const book of plain)
      expect(
        sameBook(book, back.find((b) => b.id === book.id) as BookView),
      ).toBe(true)
    expect(sameBook(plain[0], { ...back[0], title: 'x' })).toBe(false)
  })
})
