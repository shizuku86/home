import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  StoreConflict,
  createAccount,
  createStore,
  loadSodium,
} from '@shizuku86/e2ee'
import type { Sodium, Store } from '@shizuku86/e2ee'

import type * as AuthModule from './auth'
import app from './index'
import { decimal } from './sealed'
import { sqliteD1 } from './testing/sqlite-d1'
// The browser's encrypted library, run here against the real API.
import { createSealedBooks, sameBook } from '../../web/src/lib/sealed-books'
import type { BookView } from '../../web/src/lib/sealed-books'
import { readShelves, shelfBooks, syncShelfWith } from '../../web/src/lib/shelf'

// The encrypted store of packages/e2ee against this API and a real SQLite
// database, with real libsodium: what one user writes, a member they added
// reads, and what the server alters or holds back is caught by the reader.

vi.mock('./auth', async (importOriginal) => {
  const actual = await importOriginal<typeof AuthModule>()
  return {
    ...actual,
    createAuth: () => ({
      api: {
        getSession: async ({ headers }: { headers: Headers }) => {
          const id = headers.get('X-Test-User')
          return id
            ? { user: { id, email: `${id}@example.invalid`, name: id } }
            : null
        },
      },
    }),
  }
})

let sodium: Sodium
let sqlite: ReturnType<typeof sqliteD1>
let env: Record<string, unknown>

type Person = {
  id: string
  account: ReturnType<typeof createAccount>
  vault: { schema: number; [key: string]: unknown }
  checkpoints: Map<string, bigint>
  store: Store
}

function person(id: string): Person {
  const account = createAccount(sodium, id, `${id} password`, new Date(0))
  sqlite.db
    .prepare(`INSERT INTO user (id, name, email) VALUES (?, ?, ?)`)
    .run(id, `name of ${id}`, `${id}@example.invalid`)
  sqlite.db
    .prepare(
      `INSERT INTO user_key (user_id, key_version, signing_public,
        receiving_public, certificate_created_at, signature, created_at)
      VALUES (?, 1, ?, ?, 0, ?, 0)`,
    )
    .run(
      id,
      account.wire.signingPublicKey,
      account.wire.receivingPublicKey,
      account.wire.signature,
    )
  const self: Person = {
    id,
    account,
    vault: { schema: 1 },
    checkpoints: new Map(),
    store: undefined as unknown as Store,
  }
  self.store = createStore({
    sodium,
    authUserId: id,
    secrets: account.secrets,
    signingPublicKey: account.wire.signingPublicKey,
    readVault: () => self.vault,
    updateVault: async (change) => {
      const next = change(structuredClone(self.vault))
      if (next) self.vault = next
      return self.vault
    },
    checkpoints: {
      get: (key) => self.checkpoints.get(key) ?? 0n,
      raise: (key, value) => {
        if (value > (self.checkpoints.get(key) ?? 0n))
          self.checkpoints.set(key, value)
      },
    },
    transport: {
      request: async (path, init = {}) => {
        const method = init.method ?? 'GET'
        const response = await app.request(
          `/api/v1${path}`,
          {
            method,
            headers: {
              'Content-Type': 'application/json',
              'X-Test-User': id,
              ...(method === 'GET' ? {} : { 'X-Expected-User': id }),
            },
            ...(init.body === undefined
              ? {}
              : { body: JSON.stringify(init.body) }),
          },
          env,
        )
        return { status: response.status, json: await response.json() }
      },
    },
  })
  return self
}

/**
 * `a` pins `b`'s keys (as following does, 4.9), and `b` is an accepted
 * follower of `a`, so `a` may share with `b`.
 */
function pin(a: Person, b: Person) {
  sqlite.db
    .prepare(
      `INSERT OR IGNORE INTO follow (follower_id, followee_id, status,
        created_at) VALUES (?, ?, 2, 0)`,
    )
    .run(b.id, a.id)
  a.vault = {
    ...a.vault,
    contacts: {
      ...(a.vault.contacts as object),
      [b.id]: {
        name: b.id,
        keyVersion: '1',
        signingPublicKey: b.account.wire.signingPublicKey,
        receivingPublicKey: b.account.wire.receivingPublicKey,
      },
    },
  }
}

const BOOK = 1

beforeAll(async () => {
  sodium = await loadSodium()
})

let owner: Person
let friend: Person

beforeEach(() => {
  sqlite = sqliteD1()
  env = { DB: sqlite.d1, AUTH_ALLOWED_EMAIL: 'owner@example.invalid' }
  owner = person('owner')
  friend = person('friend')
})

describe('the owner’s own items', () => {
  it('writes, updates and deletes, and reads them back', async () => {
    const audience = await owner.store.privateAudience()
    expect(await owner.store.privateAudience()).toBe(audience)
    const id = await owner.store.writeItem({
      audienceId: audience,
      kind: BOOK,
      json: '{"title":"一"}',
    })
    await owner.store.writeItem({
      audienceId: audience,
      kind: BOOK,
      id,
      json: '{"title":"二"}',
    })
    expect((await owner.store.readAudience(audience)).items).toEqual([
      { id, kind: BOOK, version: 2n, state: 1, json: '{"title":"二"}' },
    ])
    // The server holds only ciphertext.
    const stored = JSON.stringify(
      sqlite.db.prepare(`SELECT * FROM sealed_item`).all(),
    )
    expect(stored).not.toContain('二')

    await owner.store.writeItem({ audienceId: audience, kind: BOOK, id })
    expect((await owner.store.readAudience(audience)).items).toEqual([
      { id, kind: BOOK, version: 3n, state: 2, json: '' },
    ])
    await expect(
      owner.store.writeItem({
        audienceId: audience,
        kind: BOOK,
        id,
        json: '{}',
      }),
    ).rejects.toThrow(/stays deleted/)
  })

  it('changes an item and its index together or not at all', async () => {
    const audience = await owner.store.privateAudience()
    // Both read index version 0; the second index write conflicts, and its
    // item must not stay behind.
    const results = await Promise.allSettled([
      owner.store.writeItem({ audienceId: audience, kind: BOOK, json: '1' }),
      owner.store.writeItem({ audienceId: audience, kind: BOOK, json: '2' }),
    ])
    expect(results.map((r) => r.status).sort()).toEqual([
      'fulfilled',
      'rejected',
    ])
    expect(results.find((r) => r.status === 'rejected')?.reason).toBeInstanceOf(
      StoreConflict,
    )
    expect(
      sqlite.db.prepare(`SELECT COUNT(*) AS n FROM sealed_item`).get(),
    ).toEqual({ n: 1 })
    const read = await owner.store.readAudience(audience)
    expect(read.items).toHaveLength(1)
    expect(read.problems).toEqual({ missing: [], mismatched: [], unlisted: [] })
  })

  it('keeps others out', async () => {
    const audience = await owner.store.privateAudience()
    await owner.store.writeItem({ audienceId: audience, kind: BOOK, json: '1' })
    pin(friend, owner)
    expect(await friend.store.listAudiences()).toEqual([])
    const response = await app.request(
      `/api/v1/audiences/${audience}/content`,
      { headers: { 'X-Test-User': 'friend' } },
      env,
    )
    expect(response.status).toBe(403)
  })
})

describe('many items at once', () => {
  it('writes them in groups, each with the index', async () => {
    const audience = await owner.store.privateAudience()
    const ids = await owner.store.writeItems(
      audience,
      Array.from({ length: 25 }, (_, i) => ({
        kind: BOOK,
        json: JSON.stringify({ n: i }),
      })),
    )
    expect(new Set(ids).size).toBe(25)
    expect(sqlite.db.prepare(`SELECT version FROM owner_index`).get()).toEqual({
      version: 2,
    })
    const read = await owner.store.readAudience(audience)
    expect(read.items).toHaveLength(25)
    expect(read.problems).toEqual({ missing: [], mismatched: [], unlisted: [] })
  })

  it('writes nothing of a group when one item is not where it was read', async () => {
    const audience = await owner.store.privateAudience()
    const [first] = await owner.store.writeItems(audience, [
      { kind: BOOK, json: '"one"' },
    ])
    await expect(
      owner.store.writeItems(audience, [
        { kind: BOOK, json: '"two"' },
        // Another device wrote version 2 meanwhile.
        { kind: BOOK, id: first, json: '"stale"', expectedVersion: 0n },
      ]),
    ).rejects.toBeInstanceOf(StoreConflict)
    const read = await owner.store.readAudience(audience)
    expect(read.items.map((item) => item.json)).toEqual(['"one"'])
  })

  it('refuses the same item twice in one request', async () => {
    const audience = await owner.store.privateAudience()
    const id = '00000000-0000-4000-8000-000000000001'
    await expect(
      owner.store.writeItems(audience, [
        { kind: BOOK, id, json: '1', expectedVersion: 0n },
        { kind: BOOK, id, json: '2', expectedVersion: 0n },
      ]),
    ).rejects.toThrow(/twice/)
  })
})

describe('sharing with a verified member (4.6 event 1)', () => {
  it('lets the member read, but not write', async () => {
    pin(owner, friend)
    pin(friend, owner)
    const audience = await owner.store.createAudience()
    const id = await owner.store.writeItem({
      audienceId: audience,
      kind: BOOK,
      json: '{"title":"共有"}',
    })
    await owner.store.addMember(audience, 'friend')

    const shared = await friend.store.listAudiences()
    expect(shared.map((a) => [a.id, a.owned])).toEqual([[audience, false]])
    expect((await friend.store.readAudience(audience)).items).toEqual([
      { id, kind: BOOK, version: 1n, state: 1, json: '{"title":"共有"}' },
    ])
    await expect(
      friend.store.writeItem({ audienceId: audience, kind: BOOK, json: '{}' }),
    ).rejects.toThrow(/only the owner/)
  })

  it('needs a verified contact, and a member who trusts the owner', async () => {
    const audience = await owner.store.createAudience()
    await expect(owner.store.addMember(audience, 'friend')).rejects.toThrow(
      /pin this person/,
    )
    pin(owner, friend)
    await owner.store.addMember(audience, 'friend')
    // The friend has not verified the owner: the audience is not trusted.
    expect(await friend.store.listAudiences()).toEqual([])
  })
})

describe('following (4.9)', () => {
  function key(p: Person) {
    const { signingPublicKey, receivingPublicKey, signature, keyVersion } =
      p.account.wire
    return {
      keyVersion,
      signingPublicKey,
      receivingPublicKey,
      signature,
      createdAt: String(p.account.wire.createdAt),
    }
  }

  it('pins a person on first sight and refuses changed keys', async () => {
    await friend.store.pinContact('owner', 'Owner', key(owner))
    await friend.store.pinContact('owner', 'Owner', key(owner))
    await expect(
      friend.store.pinContact('owner', 'Owner', {
        ...key(owner),
        signingPublicKey: friend.account.wire.signingPublicKey,
      }),
    ).rejects.toThrow()
    await expect(
      friend.store.pinContact('member', 'Member', key(owner)),
    ).rejects.toThrow(/certificate/)
  })

  it('shares the followers audience, then takes a member out', async () => {
    sqlite.db
      .prepare(
        `INSERT INTO follow (follower_id, followee_id, status, created_at)
        VALUES ('friend', 'owner', 2, 0)`,
      )
      .run()
    await owner.store.pinContact('friend', 'Friend', key(friend))
    await friend.store.pinContact('owner', 'Owner', key(owner))
    const audience = await owner.store.followersAudience()
    expect(await owner.store.followersAudience()).toBe(audience)
    await owner.store.writeItem({
      audienceId: audience,
      kind: BOOK,
      json: '{"shelf":1}',
    })
    await owner.store.addMember(audience, 'friend')
    expect(await owner.store.members(audience)).toEqual([
      { id: 'friend', listed: true, granted: true },
    ])
    expect((await friend.store.readAudience(audience)).items).toHaveLength(1)

    // The friend leaves and comes back before the owner's browser synced:
    // still listed, but the server took the grant back. Adding again
    // sends the grant without a new statement.
    sqlite.db.prepare(`DELETE FROM audience_member`).run()
    expect(await owner.store.members(audience)).toEqual([
      { id: 'friend', listed: true, granted: false },
    ])
    const version = () =>
      (
        sqlite.db
          .prepare(`SELECT version FROM audience WHERE id = ?`)
          .get(audience) as { version: number }
      ).version
    const before = version()
    await owner.store.addMember(audience, 'friend')
    expect(version()).toBe(before)
    expect(await owner.store.members(audience)).toEqual([
      { id: 'friend', listed: true, granted: true },
    ])
    expect((await friend.store.readAudience(audience)).items).toHaveLength(1)

    // The follow ends: the server takes the grant back, the owner the seat.
    sqlite.db.prepare(`DELETE FROM follow`).run()
    sqlite.db.prepare(`DELETE FROM audience_member`).run()
    await owner.store.removeMember(audience, 'friend')
    expect(await owner.store.members(audience)).toEqual([])
    expect(await friend.store.listAudiences()).toEqual([])
  })
})

describe('only accepted followers get a key (4.9)', () => {
  it('refuses a grant to someone who does not follow the owner', async () => {
    pin(owner, friend)
    sqlite.db.prepare(`DELETE FROM follow`).run()
    const audience = await owner.store.createAudience()
    await expect(owner.store.addMember(audience, 'friend')).rejects.toThrow()
    expect(
      sqlite.db.prepare(`SELECT COUNT(*) AS n FROM audience_member`).get(),
    ).toEqual({ n: 0 })
  })
})

describe('a server that alters or holds back data (8.5)', () => {
  async function written() {
    const audience = await owner.store.privateAudience()
    const first = await owner.store.writeItem({
      audienceId: audience,
      kind: BOOK,
      json: '"first"',
    })
    const second = await owner.store.writeItem({
      audienceId: audience,
      kind: BOOK,
      json: '"second"',
    })
    return { audience, first, second }
  }

  it('reports a swapped, an extra or a missing row', async () => {
    const { audience, first, second } = await written()
    // Swap first's content for second's.
    sqlite.db
      .prepare(
        `UPDATE sealed_item SET ciphertext = (SELECT ciphertext FROM
          sealed_item WHERE id = ?) WHERE id = ?`,
      )
      .run(second, first)
    let read = await owner.store.readAudience(audience)
    expect(read.problems.mismatched).toEqual([first])
    expect(read.items.map((item) => item.id)).toEqual([second])

    sqlite.db.prepare(`DELETE FROM sealed_item WHERE id = ?`).run(second)
    read = await owner.store.readAudience(audience)
    expect(read.problems.missing).toEqual([second])
  })

  it('refuses an index or statement older than this device saw', async () => {
    const audience = await owner.store.privateAudience()
    await owner.store.writeItem({ audienceId: audience, kind: BOOK, json: '1' })
    const old = sqlite.db.prepare(`SELECT * FROM owner_index`).get() as Record<
      string,
      string | number
    >
    await owner.store.writeItem({ audienceId: audience, kind: BOOK, json: '2' })
    await owner.store.readAudience(audience)
    sqlite.db
      .prepare(
        `UPDATE owner_index SET version = ?, nonce = ?, body = ?, signature = ?`,
      )
      .run(old.version, old.nonce, old.body, old.signature)
    await expect(owner.store.readAudience(audience)).rejects.toThrow(
      /rolled back/,
    )
  })

  it('refuses a statement the owner did not sign', async () => {
    pin(owner, friend)
    pin(friend, owner)
    const audience = await owner.store.createAudience()
    await owner.store.addMember(audience, 'friend')
    // The server puts back the first statement (no members) under the
    // signature of the second.
    sqlite.db.prepare(`UPDATE audience SET version = 1`).run()
    await expect(friend.store.listAudiences()).rejects.toThrow()
  })

  it('refuses a write the server answered for another epoch', async () => {
    const { audience } = await written()
    sqlite.db.prepare(`UPDATE audience SET write_epoch = 2`).run()
    await expect(owner.store.listAudiences()).rejects.toThrow(/does not match/)
  })
})

describe('versions and epochs', () => {
  it('stay within what a D1 integer reads back exactly', () => {
    expect(decimal.safeParse('9007199254740991').success).toBe(true)
    expect(decimal.safeParse('9007199254740992').success).toBe(false)
    expect(decimal.safeParse('9999999999999999').success).toBe(false)
    expect(decimal.safeParse('01').success).toBe(false)
  })
})

describe('the library in encrypted storage (stage 4)', () => {
  const book = (id: string, isbn: string, title: string): BookView => ({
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
    visibility: 'private',
    shownTo: [],
    language: 'ja',
    tags: ['タグ'],
    edition: null,
    title,
    subtitle: null,
    publisher: '出版社',
    publishedDate: '2024-01',
    description: null,
    readingNote: '# 読書メモ',
    coverImageUrl: null,
    coverApproved: false,
    metadataSource: 'manual',
    metadataSourceId: null,
    amazonUrl: null,
    amazonProductUrl: null,
    authors: [{ name: '著者', role: null }],
    copies: [
      {
        id: `${id}-copy`,
        format: 'paper',
        quantity: 1,
        status: 'owned',
        acquisitionCondition: 'new',
        purchasePrice: 700,
        priceStatus: null,
        locationId: 'location-uuid',
        locationName: '本棚',
        acquiredDate: null,
        notes: null,
      },
    ],
    readingStatus: 'finished',
    genres: ['manga'],
    rating: 4,
    locationName: '本棚',
    temporaryLocation: null,
    temporaryLocationAt: null,
    createdAt: '2025-01-01T00:00:00.000Z',
    updatedAt: '2025-01-02T00:00:00.000Z',
  })

  it('moves the plaintext books, keeps them exact, and edits them', async () => {
    const plain = Array.from({ length: 23 }, (_, i) =>
      book(
        `00000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`,
        `97840000000${String(i).padStart(2, '0')}`,
        `本 ${i}`,
      ),
    )
    const audience = await owner.store.privateAudience()
    const library = () =>
      createSealedBooks({
        store: owner.store,
        audienceId: audience,
        catalog: async () => null,
      })
    const books = library()
    await books.importBooks(plain)
    // Another tab of the same user reads it from the server.
    const other = library()
    await other.reload()
    const back = new Map(other.list().map((b) => [b.id, b]))
    for (const original of plain)
      expect(sameBook(original, back.get(original.id) as BookView)).toBe(true)
    // Only ciphertext on the server.
    expect(
      JSON.stringify(sqlite.db.prepare(`SELECT * FROM sealed_item`).all()),
    ).not.toContain('読書メモ')

    const first = plain[0]
    const edited = await books.request('PATCH', `/${first.id}`, {
      title: '新しい題',
    })
    expect(edited.status).toBe(200)
    // The other tab's copy is stale: its edit is replayed on the new one.
    const tagged = await other.request('POST', `/${first.id}/tags`, {
      tags: ['追加'],
    })
    expect(tagged.json).toMatchObject({ title: '新しい題' })
    expect((tagged.json as BookView).tags).toEqual(['タグ', '追加'])
    // A member it is not shared with sees nothing of it.
    expect(await friend.store.listAudiences()).toEqual([])
  })

  it('shows followers the public books only, and nothing private of them', async () => {
    const audience = await owner.store.privateAudience()
    const books = createSealedBooks({
      store: owner.store,
      audienceId: audience,
      catalog: async () => null,
    })
    const shown = await books.request('POST', '', {
      isbn: '9784088820453',
      title: '見せる本',
      visibility: 'public',
      readingStatus: 'finished',
      rating: 4,
      tags: ['漫画'],
      copies: [
        { purchasePrice: 4321, locationName: '秘密の棚', notes: '内緒' },
      ],
    })
    await books.request('PATCH', `/${(shown.json as BookView).id}`, {
      readingNote: '誰にも見せないメモ',
      temporaryLocation: '鞄の中',
    })
    await books.request('POST', '', {
      isbn: '9784004319849',
      title: '隠す本',
      tags: ['隠すタグ'],
    })
    pin(owner, friend)
    pin(friend, owner)
    const people = {
      listPeople: async () => [
        {
          id: 'friend',
          name: 'Friend',
          following: 'none' as const,
          follower: 'accepted' as const,
        },
      ],
      fetchKey: async () => {
        const w = friend.account.wire
        return {
          keyVersion: w.keyVersion,
          signingPublicKey: w.signingPublicKey,
          receivingPublicKey: w.receivingPublicKey,
          signature: w.signature,
          createdAt: String(w.createdAt),
        }
      },
    }
    expect(
      await syncShelfWith(owner.store, false, () => books.all(), people),
    ).toEqual({ incomplete: false })

    const shelves = await readShelves(friend.store, ['owner'])
    const shelf = shelves.get('owner')
    expect(shelf?.map((b) => b.title)).toEqual(['見せる本'])
    const text = JSON.stringify(shelfBooks(shelf ?? []))
    expect(text).not.toMatch(/隠す|4321|秘密|内緒|誰にも|鞄/)
    expect(shelfBooks(shelf ?? [])[0]).toMatchObject({
      rating: 4,
      tags: ['漫画'],
      readingStatus: 'finished',
    })
  })

  it('refuses a library the server held a book of back', async () => {
    const audience = await owner.store.privateAudience()
    const books = createSealedBooks({
      store: owner.store,
      audienceId: audience,
      catalog: async () => null,
    })
    await books.request('POST', '', { isbn: '9784088820453', title: '一' })
    await books.request('POST', '', { isbn: '9784004319849', title: '二' })
    sqlite.db.prepare(`DELETE FROM sealed_item WHERE rowid = 1`).run()
    await expect(books.request('GET', '')).rejects.toThrow(/signed index/)
  })
})
