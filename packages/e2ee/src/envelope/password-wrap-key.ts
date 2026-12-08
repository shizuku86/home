import { deriveSubkey, derivePasswordKey } from '../keys'
import type { KdfPurpose } from '../keys'
import type { Sodium } from '../sodium'

/** The key a password wraps with, for `purpose` (A.3). */
export function passwordWrapKey(
  sodium: Sodium,
  password: string,
  kdf: { salt: Uint8Array; opslimit: bigint; memlimit: bigint },
  purpose: KdfPurpose,
): Uint8Array {
  return deriveSubkey(
    sodium,
    derivePasswordKey(sodium, password, kdf.salt, kdf.opslimit, kdf.memlimit),
    purpose,
  )
}
