import { describe, expect, it } from 'vitest'
import { loadSodium } from '@shizuku86/e2ee'

import { sealTo } from './seal-to'

describe('sealTo', () => {
  it('is opened by libsodium’s crypto_box_seal_open, with that key only', async () => {
    const sodium = await loadSodium()
    const me = sodium.crypto_box_keypair()
    const other = sodium.crypto_box_keypair()
    const message = new TextEncoder().encode('{"name":"納豆","quantity":50}')
    const sealed = await sealTo(message, me.publicKey)
    expect(sealed.length).toBe(message.length + sodium.crypto_box_SEALBYTES)
    expect(
      new TextDecoder().decode(
        sodium.crypto_box_seal_open(sealed, me.publicKey, me.privateKey),
      ),
    ).toBe('{"name":"納豆","quantity":50}')
    expect(() =>
      sodium.crypto_box_seal_open(sealed, other.publicKey, other.privateKey),
    ).toThrow()
    // A new ephemeral key each time.
    expect(await sealTo(message, me.publicKey)).not.toEqual(sealed)
  })
})
