import { beforeAll, describe, expect, it } from 'vitest'
import {
  decodeAudienceStatement,
  encodeAudienceStatement,
  signAudienceStatement,
  verifyAudienceStatement,
} from './audience-statement'
import type { AudienceStatement } from './audience-statement'
import { checkAgainstIndex, openIndex, sealIndex } from './item-index'
import {
  itemRowHash,
  newAudienceKey,
  newId,
  openItem,
  rewrapItem,
  sealItem,
} from './items'
import type { ItemRow } from './items'
import { fingerprint } from './keys'
import { ItemKind, ItemState, KeyKind } from './schemas'
import { loadSodium } from './sodium'
import type { Sodium } from './sodium'

let sodium: Sodium
let key: Uint8Array
let otherKey: Uint8Array
let signing: { publicKey: Uint8Array; privateKey: Uint8Array }
const ownerId = new Uint8Array(16).fill(1)
const audienceId = new Uint8Array(16).fill(2)

beforeAll(async () => {
  sodium = await loadSodium()
  key = newAudienceKey(sodium)
  otherKey = newAudienceKey(sodium)
  signing = sodium.crypto_sign_keypair()
})

function book(version = 1n, json = '{"schema":1,"title":"本"}') {
  return sealItem(
    sodium,
    key,
    {
      itemId: new Uint8Array(16).fill(9),
      ownerId,
      kind: ItemKind.book,
      state: ItemState.live,
      audienceId,
      epoch: 1n,
      version,
    },
    json,
  )
}

describe('items (4.5)', () => {
  it('opens with the audience key of its epoch only', () => {
    const row = book()
    expect(openItem(sodium, key, row)).toBe('{"schema":1,"title":"本"}')
    expect(() => openItem(sodium, otherKey, row)).toThrow(/decryption/)
  })

  it('uses a new data key and content ID on every write', () => {
    const a = book(1n)
    const b = book(2n)
    expect(a.contentId).not.toEqual(b.contentId)
    expect(a.ciphertext).not.toEqual(b.ciphertext)
  })

  it.each<[string, (row: ItemRow) => ItemRow]>([
    ['another version', (row) => ({ ...row, version: 2n })],
    ['another epoch', (row) => ({ ...row, epoch: 2n })],
    ['another audience', (row) => ({ ...row, audienceId: newId(sodium) })],
    ['another item', (row) => ({ ...row, itemId: newId(sodium) })],
    ['another kind', (row) => ({ ...row, kind: ItemKind.photo })],
    ['a tombstone made live', (row) => ({ ...row, state: ItemState.deleted })],
    [
      'another item’s content',
      (row) => {
        const other = book()
        return {
          ...row,
          contentNonce: other.contentNonce,
          ciphertext: other.ciphertext,
        }
      },
    ],
  ])('refuses a row moved to %s', (_, change) => {
    expect(() => openItem(sodium, key, change(book()))).toThrow()
  })

  it('stores a deletion as an empty tombstone', () => {
    const tombstone = sealItem(
      sodium,
      key,
      { ...book(), state: ItemState.deleted, version: 2n },
      '',
    )
    expect(openItem(sodium, key, tombstone)).toBe('')
    expect(() =>
      sealItem(sodium, key, { ...book(), state: ItemState.deleted }, '{}'),
    ).toThrow(/tombstone/)
  })

  it('rewraps for another audience without touching the content', () => {
    const row = book()
    const target = newId(sodium)
    const moved = rewrapItem(
      sodium,
      { audienceKey: key, row },
      { audienceKey: otherKey, audienceId: target, epoch: 1n, version: 2n },
    )
    expect(moved.ciphertext).toEqual(row.ciphertext)
    expect(moved.wrapNonce).not.toEqual(row.wrapNonce)
    expect(openItem(sodium, otherKey, moved)).toBe(openItem(sodium, key, row))
    expect(() => openItem(sodium, key, moved)).toThrow()
  })
})

describe('the signed index (4.5)', () => {
  const header = { ownerId, audienceId, epoch: 1n, indexVersion: 3n }

  function indexed(rows: ItemRow[]) {
    return sealIndex(
      sodium,
      key,
      signing.privateKey,
      header,
      rows.map((row) => ({
        itemId: row.itemId,
        itemVersion: row.version,
        state: row.state,
        rowHash: itemRowHash(sodium, row),
      })),
    )
  }

  it('lists the rows and detects rollback, swaps and hidden rows', () => {
    const row = book()
    const sealed = indexed([row])
    const entries = openIndex(
      sodium,
      key,
      signing.publicKey,
      header,
      3n,
      sealed,
    )
    expect(checkAgainstIndex(sodium, entries, [row])).toEqual({
      missing: [],
      mismatched: [],
      unlisted: [],
    })
    // An older version of the same item.
    const older = { ...book(1n), itemId: row.itemId }
    expect(checkAgainstIndex(sodium, entries, [older]).mismatched).toHaveLength(
      1,
    )
    // Hidden, or one the owner never listed.
    expect(checkAgainstIndex(sodium, entries, []).missing).toHaveLength(1)
    const extra = { ...book(), itemId: newId(sodium) }
    expect(
      checkAgainstIndex(sodium, entries, [row, extra]).unlisted,
    ).toHaveLength(1)
  })

  it('refuses an older index, another header or another signer', () => {
    const sealed = indexed([book()])
    expect(() =>
      openIndex(sodium, key, signing.publicKey, header, 4n, sealed),
    ).toThrow(/rolled back/)
    expect(() =>
      openIndex(
        sodium,
        key,
        signing.publicKey,
        { ...header, epoch: 2n },
        0n,
        sealed,
      ),
    ).toThrow(/signature/)
    const stranger = sodium.crypto_sign_keypair()
    expect(() =>
      openIndex(sodium, key, stranger.publicKey, header, 0n, sealed),
    ).toThrow(/signature/)
  })
})

describe('audience statements (4.4)', () => {
  it('round-trips and verifies with the owner key', () => {
    const statement: AudienceStatement = {
      audienceId,
      ownerId,
      ownerSigningFingerprint: fingerprint(
        sodium,
        KeyKind.signing,
        signing.publicKey,
      ),
      version: 1n,
      writeEpoch: 1n,
      readableEpochs: [1n],
      members: [],
    }
    const signature = signAudienceStatement(
      sodium,
      statement,
      signing.publicKey,
      signing.privateKey,
    )
    const decoded = decodeAudienceStatement(encodeAudienceStatement(statement))
    expect(
      verifyAudienceStatement(
        sodium,
        decoded,
        signature,
        signing.publicKey,
        1n,
      ),
    ).toEqual(statement)
    expect(() =>
      signAudienceStatement(
        sodium,
        statement,
        sodium.crypto_sign_keypair().publicKey,
        signing.privateKey,
      ),
    ).toThrow(/another owner/)
  })
})
