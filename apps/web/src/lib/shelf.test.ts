import { describe, expect, it } from 'vitest'
import type { BookView } from './sealed-books'
import {
  createShelfCache,
  readShelf,
  readShelves,
  shelfBooks,
  shelfOf,
  syncShelfWith,
} from './shelf'
import type { Person, ShelfStore } from './shelf'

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
      items: shelf ? [{ ...shelf, kind: 1, state: 1 }] : [],
      problems: { missing: [], mismatched: [], unlisted: [] },
    }),
    writeItem: async (write) => {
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
  return { store, calls, members, ungranted, shelf: () => shelf }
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
    await syncShelfWith(memory.store, false, async () => [book('本')], {
      ...api([person('asking', 'asked')]),
    })
    expect(memory.calls).toEqual([])
  })

  it('adds accepted followers, drops the others, writes on change only', async () => {
    const memory = memoryStore()
    const books = [book('本')]
    await syncShelfWith(
      memory.store,
      false,
      async () => books,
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
      async () => books,
      api([person('friend', 'accepted')]),
    )
    expect(memory.calls).toEqual([])

    books.push(book('二冊目'))
    await syncShelfWith(
      memory.store,
      true,
      async () => books,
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
      await syncShelfWith(memory.store, false, async () => books, people),
    ).toEqual({ incomplete: true })
    // The shelf is written all the same.
    expect(memory.calls).toContain('write')
    offline = false
    expect(
      await syncShelfWith(memory.store, true, async () => books, people),
    ).toEqual({ incomplete: false })
    expect([...memory.members]).toEqual(['friend'])
  })

  it('gives the key again to a listed follower who lost it', async () => {
    const memory = memoryStore()
    const books = [book('本')]
    const people = api([person('friend', 'accepted')])
    await syncShelfWith(memory.store, false, async () => books, people)
    memory.ungranted.add('friend')
    memory.calls.length = 0
    await syncShelfWith(memory.store, true, async () => books, people)
    expect(memory.calls).toEqual(['pin friend', 'add friend'])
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
    expect((await readShelf(store, 'friend'))?.map((b) => b.title)).toEqual([
      '本',
    ])
    expect(await readShelf(store, 'other')).toBeUndefined()
  })
})
