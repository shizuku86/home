import { describe, expect, it } from 'vitest'
import type { BookView } from '../books/book-view'
import type { Person } from './person'
import { readShelf, readShelves } from './read-shelves'
import { readSleep } from './read-sleep'
import type { Shelf } from './shelf-book'
import { shelfBooks } from './shelf-books'
import { createShelfCache } from './shelf-cache'
import { shelfOf } from './shelf-of'
import { syncShelfWith } from './sync-shelf'
import type { ShelfStore } from './sync-shelf'
import { parseSleepShare, sleepShareOf } from '../shared-sleep'
import type { Store } from '@shizuku86/e2ee'

// The shelf's rules over a store in memory: who is a member, and when the
// shelf is written. The encryption and the server's checks are tested with
// the real store and API (apps/api/src/sealed.test.ts, follows.test.ts).

function book(title: string, extra: Partial<BookView> = {}): BookView {
  return {
    title,
    subtitle: null,
    authors: [{ name: `${title}の著者` }],
    seriesName: null,
    volumeNumber: null,
    publisher: null,
    coverImageUrl: null,
    tags: [],
    readingStatus: 'read',
    rating: 4,
    readingNote: '秘密のメモ',
    isbn13: '9784088820453',
    label: null,
    labelNumber: null,
    genres: ['manga'],
    language: 'ja',
    publishedDate: '2026-01-02',
    createdAt: '2026-11-30T12:34:56.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    temporaryLocation: '鞄の中',
    visibility: 'public',
    shownTo: [],
    copies: [{ purchasePrice: 1234, locationName: '書斎', notes: 'メモ' }],
    ...extra,
  } as unknown as BookView
}

function memoryStore() {
  const calls: string[] = []
  let audience: string | undefined
  const members = new Set<string>()
  /** Listed in the statement, but the server holds no key for them. */
  const ungranted = new Set<string>()
  let shelf: { id: string; version: bigint; json: string } | undefined
  let sleep:
    { id: string; version: bigint; json: string; state: number } | undefined
  const store: ShelfStore = {
    followersAudience: async () => {
      if (!audience) calls.push('create')
      audience ??= 'followers'
      return audience
    },
    members: async () =>
      [...members].map((id) => ({
        id,
        listed: true,
        granted: !ungranted.has(id),
      })),
    pinContact: async (id) => {
      calls.push(`pin ${id}`)
      if (id === 'changed') throw new Error('keys changed')
    },
    addMember: async (_a, id) => {
      calls.push(`add ${id}`)
      members.add(id)
      ungranted.delete(id)
    },
    removeMember: async (_a, id) => {
      calls.push(`remove ${id}`)
      members.delete(id)
    },
    readAudience: async () => ({
      items: [
        ...(shelf ? [{ ...shelf, kind: 1, state: 1 }] : []),
        ...(sleep ? [{ ...sleep, kind: 6 }] : []),
      ],
      problems: { missing: [], mismatched: [], unlisted: [] },
    }),
    writeItem: async (write) => {
      if (write.kind === 6) {
        calls.push(write.json === undefined ? 'delete sleep' : 'write sleep')
        expect(write.expectedVersion).toBe(
          sleep?.state === 1 ? sleep.version : 0n,
        )
        sleep = {
          id: write.id ?? 'sleep',
          version: (sleep?.version ?? 0n) + 1n,
          json: write.json ?? '',
          state: write.json === undefined ? 2 : 1,
        }
        return sleep.id
      }
      calls.push('write')
      expect(write.expectedVersion).toBe(shelf?.version ?? 0n)
      shelf = {
        id: write.id ?? 'shelf',
        version: (shelf?.version ?? 0n) + 1n,
        json: write.json ?? '',
      }
      return shelf.id
    },
  }
  return {
    store,
    calls,
    members,
    ungranted,
    shelf: () => shelf,
    sleep: () => sleep,
  }
}

const person = (
  id: string,
  follower: Person['follower'],
  following: Person['following'] = 'none',
): Person => ({ id, name: id, follower, following })

const api = (people: Person[]) => ({
  listPeople: async () => people,
  fetchKey: async () => ({
    keyVersion: '1',
    signingPublicKey: 's',
    receivingPublicKey: 'r',
    createdAt: '0',
    signature: 'g',
  }),
})

describe('the shelf', () => {
  it('holds only the public side of the books', () => {
    const text = shelfOf([book('本')])
    expect(JSON.parse(text)).toEqual({
      shelf: 1,
      books: [
        {
          title: '本',
          subtitle: null,
          authors: ['本の著者'],
          seriesName: null,
          volumeNumber: null,
          publisher: null,
          coverImageUrl: null,
          tags: [],
          readingStatus: 'read',
          rating: 4,
          isbn13: '9784088820453',
          label: null,
          labelNumber: null,
          genres: ['manga'],
          language: 'ja',
          publishedDate: '2026-01-02',
          addedOn: '2026-11-30',
        },
      ],
    })
    expect(text).not.toMatch(/秘密|1234|書斎|メモ|鞄|2026-12-01|T12/)
  })

  it('shows only the rated books, and how it opens, when so chosen', () => {
    const books = [book('評価'), book('未評価', { rating: null })]
    const titles = (text: string) =>
      (JSON.parse(text) as Shelf).books.map((b) => b.title)
    expect(titles(shelfOf(books))).toEqual(['未評価', '評価'])
    const view = {
      books: { sort: 'rating', group: 'series', layout: 'table' },
    } as const
    const text = shelfOf(books, undefined, { ratedOnly: true, view })
    expect(titles(text)).toEqual(['評価'])
    expect((JSON.parse(text) as Shelf).view).toEqual(view)
    // Nothing chosen: no view at all, as before.
    expect(JSON.parse(shelfOf(books))).not.toHaveProperty('view')
  })

  it('leaves out the books that are not public', () => {
    const books = [
      book('公開'),
      book('隠す', { visibility: 'private' }),
      // Stored before the setting existed.
      book('古い', { visibility: undefined }),
    ]
    expect(
      (JSON.parse(shelfOf(books)) as { books: { title: string }[] }).books.map(
        (b) => b.title,
      ),
    ).toEqual(['公開'])
  })

  it('creates nothing while nobody follows', async () => {
    const memory = memoryStore()
    await syncShelfWith(
      memory.store,
      false,
      async () => shelfOf([book('本')]),
      {
        ...api([person('asking', 'asked')]),
      },
    )
    expect(memory.calls).toEqual([])
  })

  it('adds accepted followers, drops the others, writes on change only', async () => {
    const memory = memoryStore()
    const books = [book('本')]
    await syncShelfWith(
      memory.store,
      false,
      async () => shelfOf(books),
      api([
        person('friend', 'accepted'),
        person('asking', 'asked'),
        person('changed', 'accepted'),
      ]),
    )
    expect(memory.calls).toEqual([
      'create',
      'pin friend',
      'add friend',
      'pin changed',
      'write',
    ])
    expect([...memory.members]).toEqual(['friend'])

    memory.calls.length = 0
    await syncShelfWith(
      memory.store,
      true,
      async () => shelfOf(books),
      api([person('friend', 'accepted')]),
    )
    expect(memory.calls).toEqual([])

    books.push(book('二冊目'))
    await syncShelfWith(
      memory.store,
      true,
      async () => shelfOf(books),
      api([person('friend', 'none')]),
    )
    expect(memory.calls).toEqual(['remove friend', 'write'])
    expect(memory.shelf()?.version).toBe(2n)
  })

  it('says a sync was incomplete when a follower could not be added for now', async () => {
    const memory = memoryStore()
    const books = [book('本')]
    let offline = true
    const people = {
      ...api([person('friend', 'accepted'), person('changed', 'accepted')]),
      fetchKey: async (id: string) => {
        if (offline && id === 'friend') throw new Error('Failed to fetch')
        return api([]).fetchKey()
      },
    }
    // `changed` alone would not be retried; `friend` offline is.
    expect(
      await syncShelfWith(
        memory.store,
        false,
        async () => shelfOf(books),
        people,
      ),
    ).toEqual({ incomplete: true })
    // The shelf is written all the same.
    expect(memory.calls).toContain('write')
    offline = false
    expect(
      await syncShelfWith(
        memory.store,
        true,
        async () => shelfOf(books),
        people,
      ),
    ).toEqual({ incomplete: false })
    expect([...memory.members]).toEqual(['friend'])
  })

  it('gives the key again to a listed follower who lost it', async () => {
    const memory = memoryStore()
    const books = [book('本')]
    const people = api([person('friend', 'accepted')])
    await syncShelfWith(memory.store, false, async () => shelfOf(books), people)
    memory.ungranted.add('friend')
    memory.calls.length = 0
    await syncShelfWith(memory.store, true, async () => shelfOf(books), people)
    expect(memory.calls).toEqual(['pin friend', 'add friend'])
  })

  it('shows an added account the books chosen for it only (A2-4)', () => {
    const work = '11111111-1111-4111-8111-111111111111'
    const books = [
      book('メインだけ'),
      book('両方', { shownTo: [work] }),
      book('仕事だけ', { visibility: 'private', shownTo: [work] }),
    ]
    const titles = (persona?: string) =>
      (
        JSON.parse(shelfOf(books, persona)) as { books: { title: string }[] }
      ).books.map((b) => b.title)
    expect(titles().sort()).toEqual(['メインだけ', '両方'].sort())
    expect(titles(work).sort()).toEqual(['仕事だけ', '両方'].sort())
    expect(titles('22222222-2222-4222-8222-222222222222')).toEqual([])
  })

  it('becomes books for the list, with nothing but the shelf in them', () => {
    const shelf = JSON.parse(
      shelfOf([book('公開'), book('隠す', { visibility: 'private' })]),
    ) as { books: Parameters<typeof shelfBooks>[0] }
    const [only, ...rest] = shelfBooks(shelf.books)
    expect(rest).toEqual([])
    expect(only).toMatchObject({
      title: '公開',
      authors: [{ name: '公開の著者' }],
      genres: ['manga'],
      rating: 4,
      createdAt: '2026-11-30',
      copies: [],
    })
    expect(only).not.toHaveProperty('locationName')
    expect(only).not.toHaveProperty('temporaryLocation')
    expect(only).not.toHaveProperty('updatedAt')
    // An older shelf, without the later fields, still reads.
    expect(
      shelfBooks([
        {
          title: '古い',
          subtitle: null,
          authors: ['著者'],
          seriesName: null,
          volumeNumber: null,
          publisher: null,
          coverImageUrl: null,
          tags: [],
          readingStatus: 'unread',
          rating: null,
        },
      ])[0],
    ).toMatchObject({ title: '古い', genres: [], isbn13: null })
  })

  it('shares a magazine issue’s 雑誌コード and 号, never its barcode', () => {
    const magazine = {
      code: '09971',
      jan: '4912099710165',
      year: 2026,
      issue: 1,
      week: null,
      extra: false,
    }
    const text = shelfOf([book('雑誌 2026年1月号', { magazine }), book('本')])
    expect(text).not.toContain('4912099710165')
    const shelf = JSON.parse(text) as {
      books: Parameters<typeof shelfBooks>[0]
    }
    const listed = shelfBooks(shelf.books)
    const issue = listed.find((b) => b.title === '雑誌 2026年1月号')!
    const other = listed.find((b) => b.title === '本')!
    expect(issue.magazine).toEqual({ ...magazine, jan: null })
    expect(other).not.toHaveProperty('magazine')
    // Something else in its place is not an issue.
    expect(
      shelfBooks([{ ...shelf.books[0], magazine: { code: 'x' } as never }])[0],
    ).not.toHaveProperty('magazine')
  })

  it('keeps no shelf of someone unfollowed while it was being read', async () => {
    const cache = createShelfCache()
    const shelf = [{ title: '本' }] as never
    let finish: (value: Map<string, never>) => void = () => undefined
    const reading = cache.load(
      'me',
      ['friend', 'other'],
      () =>
        new Promise((resolve) => {
          finish = resolve
        }),
    )
    cache.forget('me', 'friend')
    finish(
      new Map([
        ['friend', shelf],
        ['other', shelf],
      ]),
    )
    expect([...(await reading).keys()]).toEqual(['other'])
    expect(cache.get('me', 'friend')).toBeUndefined()
    expect(cache.get('me', 'other')).toBe(shelf)
    // Another login in the tab sees none of it.
    expect(cache.get('someone', 'other')).toBeUndefined()
    // Read again later, it is kept.
    await cache.load('me', ['friend'], async () => new Map([['friend', shelf]]))
    expect(cache.get('me', 'friend')).toBe(shelf)
  })

  it('reads several shelves with one list of audiences', async () => {
    const text = shelfOf([book('本')])
    let lists = 0
    const read: unknown[] = []
    const store = {
      listAudiences: async () => {
        lists++
        return [
          { id: 'mine', ownerId: 'me', owned: true },
          { id: 'a', ownerId: 'alice', owned: false },
          { id: 'b', ownerId: 'bob', owned: false },
        ] as never
      },
      readAudience: async (_id: string, verified?: unknown) => {
        read.push(verified)
        return {
          items: [{ id: 'x', kind: 1, version: 1n, state: 1, json: text }],
          problems: { missing: [], mismatched: [], unlisted: [] },
        }
      },
    }
    const shelves = await readShelves(store, ['alice', 'bob', 'carol'])
    expect([...shelves.keys()].sort()).toEqual(['alice', 'bob'])
    expect(lists).toBe(1)
    // Each read is given the audience already checked.
    expect(read).toHaveLength(2)
    expect(read.every((a) => a !== undefined)).toBe(true)
  })

  it('reads the shelf of someone who shares one, and nobody else’s', async () => {
    const text = shelfOf([book('本')])
    const store = {
      listAudiences: async () =>
        [
          { id: 'mine', ownerId: 'me', owned: true },
          { id: 'theirs', ownerId: 'friend', owned: false },
        ] as never,
      readAudience: async (id: string) => ({
        items: [
          { id: 'x', kind: 1, version: 1n, state: 1, json: text + '' },
        ].filter(() => id === 'theirs'),
        problems: { missing: [], mismatched: [], unlisted: [] },
      }),
    }
    expect(
      (await readShelf(store, 'friend'))?.books.map((b) => b.title),
    ).toEqual(['本'])
    expect(await readShelf(store, 'other')).toBeUndefined()
  })
})

describe('the shared sleep records', () => {
  const records = [
    {
      id: 'a',
      sleptAt: '2026-12-01T14:00:00.000Z',
      wokeAt: '2026-12-01T21:00:00.000Z',
      updatedAt: 'x',
    },
    {
      id: 'b',
      sleptAt: '2026-12-02T14:30:00.000Z',
      wokeAt: null,
      updatedAt: 'y',
    },
  ]

  it('holds the times only, the newest first', () => {
    const text = sleepShareOf(records, 4)
    expect(JSON.parse(text)).toEqual({
      sleep: 1,
      dayStartHour: 4,
      records: [
        { sleptAt: '2026-12-02T14:30:00.000Z', wokeAt: null },
        {
          sleptAt: '2026-12-01T14:00:00.000Z',
          wokeAt: '2026-12-01T21:00:00.000Z',
        },
      ],
    })
    expect(parseSleepShare(text)).toEqual({
      dayStartHour: 4,
      marks: [],
      records: JSON.parse(text).records,
    })
    expect(parseSleepShare('{"shelf":1,"books":[]}')).toBeUndefined()
    expect(parseSleepShare('not json')).toBeUndefined()
  })

  it('is written when public, changed when the records change, deleted when private', async () => {
    const memory = memoryStore()
    const people = api([person('friend', 'accepted')])
    const books = async () => shelfOf([book('本')])
    let shared: string | null = sleepShareOf(records, 5)
    const sleep = async () => shared
    await syncShelfWith(memory.store, false, books, people, sleep)
    expect(memory.calls).toContain('write sleep')
    expect(memory.sleep()?.json).toBe(shared)

    memory.calls.length = 0
    await syncShelfWith(memory.store, true, books, people, sleep)
    expect(memory.calls).toEqual([])

    shared = sleepShareOf(records.slice(0, 1), 5)
    await syncShelfWith(memory.store, true, books, people, sleep)
    expect(memory.calls).toEqual(['write sleep'])

    memory.calls.length = 0
    shared = null
    await syncShelfWith(memory.store, true, books, people, sleep)
    expect(memory.calls).toEqual(['delete sleep'])
    expect(memory.sleep()?.state).toBe(2)
    // The shelf is not mistaken for it, nor it for the shelf.
    expect(memory.shelf()?.json).toContain('本')

    memory.calls.length = 0
    await syncShelfWith(memory.store, true, books, people, sleep)
    expect(memory.calls).toEqual([])
    // Public again: a new copy.
    shared = sleepShareOf(records, 5)
    await syncShelfWith(memory.store, true, books, people, sleep)
    expect(memory.calls).toEqual(['write sleep'])
  })

  it('is left alone when the sync is not given it', async () => {
    const memory = memoryStore()
    const people = api([person('friend', 'accepted')])
    const books = async () => shelfOf([book('本')])
    await syncShelfWith(memory.store, false, books, people, async () =>
      sleepShareOf(records, 5),
    )
    memory.calls.length = 0
    await syncShelfWith(memory.store, true, books, people)
    expect(memory.calls).toEqual([])
  })

  it('is read by a follower, apart from the shelf', async () => {
    const audience = {
      id: 'followers',
      ownerId: 'owner',
      owned: false,
    } as Awaited<ReturnType<Store['listAudiences']>>[number]
    const items = [
      {
        id: 'shelf',
        kind: 1,
        state: 1,
        version: 1n,
        json: shelfOf([book('本')]),
      },
      {
        id: 'sleep',
        kind: 6,
        state: 1,
        version: 1n,
        json: sleepShareOf(records, 5),
      },
    ]
    const reader = {
      listAudiences: async () => [audience],
      readAudience: async () => ({
        items,
        problems: { missing: [], mismatched: [], unlisted: [] },
      }),
    }
    expect((await readSleep(reader, 'owner'))?.records).toHaveLength(2)
    expect(await readSleep(reader, 'someone else')).toBeUndefined()
    expect((await readShelf(reader, 'owner'))?.books[0]?.title).toBe('本')
    items[1].state = 2
    expect(await readSleep(reader, 'owner')).toBeUndefined()
  })

  it('is shared before the library is encrypted, the shelf left alone', async () => {
    const memory = memoryStore()
    const people = api([person('friend', 'accepted')])
    await syncShelfWith(memory.store, false, undefined, people, async () =>
      sleepShareOf(records, 5),
    )
    expect(memory.calls).toEqual([
      'create',
      'pin friend',
      'add friend',
      'write sleep',
    ])
    expect(memory.shelf()).toBeUndefined()
  })

  it('makes nothing with no library and the records private', async () => {
    const memory = memoryStore()
    await syncShelfWith(
      memory.store,
      false,
      undefined,
      api([person('friend', 'accepted')]),
      async () => null,
    )
    expect(memory.calls).toEqual([])
  })
})
