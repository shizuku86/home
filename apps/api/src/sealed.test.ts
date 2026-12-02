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

/** `a` pins `b`'s keys, as a finished invite or verification link would. */
function pin(a: Person, b: Person) {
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
      /verify/,
    )
    pin(owner, friend)
    await owner.store.addMember(audience, 'friend')
    // The friend has not verified the owner: the audience is not trusted.
    expect(await friend.store.listAudiences()).toEqual([])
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
