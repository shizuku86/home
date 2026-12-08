import { encode } from '../canonical'
import { userIdSchema } from '../schemas'
import type { Sodium } from '../sodium'

/** The 16-byte account ID used inside every signed record (A.1). */
export function accountId(sodium: Sodium, authUserId: string): Uint8Array {
  return sodium.crypto_generichash(
    16,
    encode(userIdSchema, { authUserId }),
    null,
  )
}
