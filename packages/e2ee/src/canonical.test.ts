import { describe, expect, it } from 'vitest'
import {
  DEFAULT_MAX_BYTES,
  decode,
  encode,
  enumType,
  idType,
  listType,
  structType,
  u64Type,
  uuidBytes,
  uuidString,
} from './canonical'
import type { Schema } from './canonical'
import { audienceSchema, indexBodySchema, revokeSchema } from './schemas'
import { CryptoFormatError } from './sodium'

const hex = (bytes: Uint8Array) => Buffer.from(bytes).toString('hex')

const sample: Schema = {
  purpose: 'test/v1',
  fields: [
    { name: 'id', type: idType },
    { name: 'n', type: u64Type },
    { name: 'e', type: enumType([1, 2]) },
    { name: 's', type: { kind: 'str', maxBytes: 8 } },
    { name: 'l', type: listType(u64Type, 3) },
  ],
}
const value = {
  id: new Uint8Array(16).fill(1),
  n: 258n,
  e: 2,
  s: 'é',
  l: [3n, 1n],
}

describe('canonical encoding', () => {
  it('writes length-prefixed fields after the purpose', () => {
    expect(hex(encode(sample, value))).toBe(
      [
        '00000007' + hex(new TextEncoder().encode('test/v1')),
        '00000010' + '01'.repeat(16),
        '00000008' + '0000000000000102',
        '00000001' + '02',
        '00000002' + 'c3a9',
        // list: count, then enc(element) sorted by bytes
        '0000001c' +
          '00000002' +
          '00000008' +
          '0000000000000001' +
          '00000008' +
          '0000000000000003',
      ].join(''),
    )
  })

  it('round-trips, with lists in canonical order', () => {
    expect(decode(sample, encode(sample, value))).toEqual({
      ...value,
      l: [1n, 3n],
    })
  })

  it('sorts lists the same way whatever the input order', () => {
    expect(encode(sample, { ...value, l: [1n, 3n] })).toEqual(
      encode(sample, value),
    )
  })

  it.each([
    ['a missing field', { ...value, n: undefined }],
    ['an unknown field', { ...value, extra: 1n }],
    ['a wrong id length', { ...value, id: new Uint8Array(15) }],
    ['a negative integer', { ...value, n: -1n }],
    ['an integer over 64 bits', { ...value, n: 1n << 64n }],
    ['an unknown enum code', { ...value, e: 3 }],
    ['a non-NFC string', { ...value, s: 'é' }],
    ['a string over its limit', { ...value, s: 'abcdefghi' }],
    ['a duplicate list element', { ...value, l: [1n, 1n] }],
    ['too many list elements', { ...value, l: [1n, 2n, 3n, 4n] }],
  ])('refuses to encode %s', (_, bad) => {
    const record = Object.fromEntries(
      Object.entries(bad).filter(([, v]) => v !== undefined),
    )
    expect(() => encode(sample, record as never)).toThrow(CryptoFormatError)
  })

  const good = encode(sample, value)
  const tampered = (change: (bytes: Uint8Array) => Uint8Array) =>
    change(good.slice())

  it.each([
    ['a different purpose', tampered((b) => ((b[4] = 0x54), b))],
    ['trailing bytes', tampered((b) => Uint8Array.from([...b, 0]))],
    ['a truncated field', tampered((b) => b.subarray(0, b.length - 1))],
    [
      'a wrong field length',
      tampered((b) => {
        b[14] = 0x0f
        return b
      }),
    ],
    [
      'an unknown enum code',
      tampered((b) => {
        b[4 + 7 + 4 + 16 + 4 + 8 + 4] = 9
        return b
      }),
    ],
    [
      'list elements out of order',
      // Swap the two 12-byte list elements at the end.
      tampered((b) => {
        const end = b.length
        const first = b.slice(end - 24, end - 12)
        const second = b.slice(end - 12)
        b.set(second, end - 24)
        b.set(first, end - 12)
        return b
      }),
    ],
  ])('rejects %s', (_, bytes) => {
    expect(() => decode(sample, bytes)).toThrow(CryptoFormatError)
  })

  it('rejects a non-NFC string on decode', () => {
    const schema: Schema = {
      purpose: 'test/v1',
      fields: [{ name: 's', type: { kind: 'str', maxBytes: 8 } }],
    }
    const bytes = encode(schema, { s: 'é' })
    const decomposed = new TextEncoder().encode('é')
    const forged = new Uint8Array([
      ...bytes.subarray(0, 4 + 7),
      0,
      0,
      0,
      decomposed.length,
      ...decomposed,
    ])
    expect(() => decode(schema, forged)).toThrow(/not NFC/)
  })

  it('rejects encodings over the size limit', () => {
    const big: Schema = {
      purpose: 'test/v1',
      fields: [{ name: 'l', type: listType(u64Type, 200_000) }],
    }
    const items = Array.from({ length: DEFAULT_MAX_BYTES / 12 + 1 }, (_, i) =>
      BigInt(i),
    )
    expect(() => encode(big, { l: items })).toThrow(/too large/)
  })

  it('allows the index body its larger limit', () => {
    const entries = Array.from({ length: 100_000 }, (_, i) => {
      const id = new Uint8Array(16)
      new DataView(id.buffer).setUint32(12, i)
      return {
        itemId: id,
        itemVersion: 1n,
        state: 1,
        rowHash: new Uint8Array(32),
      }
    })
    const bytes = encode(indexBodySchema, { entries })
    expect(bytes.length).toBeGreaterThan(DEFAULT_MAX_BYTES)
    expect(bytes.length).toBeLessThanOrEqual(8 * 1024 * 1024)
    expect((decode(indexBodySchema, bytes).entries as unknown[]).length).toBe(
      100_000,
    )
    // Builds and encodes about 8 MiB: slow when every test file runs at once.
  }, 20_000)

  it('encodes nested structs inside lists', () => {
    const member = (n: number) => ({
      userId: new Uint8Array(16).fill(n),
      signingFingerprint: new Uint8Array(32).fill(n),
      receivingFingerprint: new Uint8Array(32).fill(n + 1),
    })
    const audience = {
      audienceId: new Uint8Array(16).fill(9),
      ownerId: new Uint8Array(16).fill(8),
      ownerSigningFingerprint: new Uint8Array(32).fill(7),
      version: 1n,
      writeEpoch: 2n,
      readableEpochs: [2n, 1n],
      members: [member(5), member(3)],
    }
    const decoded = decode(audienceSchema, encode(audienceSchema, audience))
    expect(decoded.readableEpochs).toEqual([1n, 2n])
    expect(decoded.members).toEqual([member(3), member(5)])
    expect(() =>
      encode(audienceSchema, { ...audience, readableEpochs: [1n, 2n, 3n] }),
    ).toThrow(CryptoFormatError)
    expect(() =>
      encode(revokeSchema, {
        userId: new Uint8Array(16),
        revoked: [{ kind: 1, fingerprint: new Uint8Array(31) }],
        createdAt: 0n,
      }),
    ).toThrow(CryptoFormatError)
  })

  it('needs structs to be records', () => {
    const schema: Schema = {
      purpose: 'test/v1',
      fields: [{ name: 'x', type: structType([{ name: 'n', type: u64Type }]) }],
    }
    expect(() => encode(schema, { x: [1n] })).toThrow(CryptoFormatError)
  })
})

describe('UUID bytes', () => {
  it('converts both ways', () => {
    const id = '0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0'
    expect(hex(uuidBytes(id))).toBe('0f1e2d3c4b5a69788796a5b4c3d2e1f0')
    expect(uuidString(uuidBytes(id))).toBe(id)
    expect(() => uuidBytes('0F1E2D3C-4B5A-6978-8796-A5B4C3D2E1F0')).toThrow()
  })
})
