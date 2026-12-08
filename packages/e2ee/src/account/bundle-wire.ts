import type { BundleRow } from '../envelope'
import type { Sodium } from '../sodium'
import { fromBase64, toBase64 } from './base64'
import type { WireBundle } from './wire-account'

export function bundleToWire(sodium: Sodium, row: BundleRow): WireBundle {
  return {
    kind: row.kind,
    kdf: row.kdf,
    opslimit: row.opslimit.toString(),
    memlimit: row.memlimit.toString(),
    salt: toBase64(sodium, row.salt),
    nonce: toBase64(sodium, row.nonce),
    ciphertext: toBase64(sodium, row.ciphertext),
  }
}

/** A row as served, for the user and key version its certificate names. */
export function bundleFromWire(
  sodium: Sodium,
  userId: Uint8Array,
  keyVersion: bigint,
  wire: WireBundle,
): BundleRow {
  return {
    userId,
    keyVersion,
    kind: wire.kind as BundleRow['kind'],
    kdf: wire.kdf as BundleRow['kdf'],
    opslimit: BigInt(wire.opslimit),
    memlimit: BigInt(wire.memlimit),
    salt: fromBase64(sodium, wire.salt, 16),
    nonce: fromBase64(sodium, wire.nonce, 24),
    ciphertext: fromBase64(sodium, wire.ciphertext),
  }
}
