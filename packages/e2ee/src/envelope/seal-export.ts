import { encode } from '../canonical'
import { PASSWORD_KDF } from '../keys'
import { exportSchema } from '../schemas'
import { concatBytes } from '../sodium'
import type { Sodium } from '../sodium'
import { aeadEncrypt } from '../aead'
import { EXPORT_MAGIC } from './export-format'
import { passwordWrapKey } from './password-wrap-key'
import { encodeText } from '../text'

/** Seals an export file with `salt` and `nonce`, for the test vectors only. */
export function sealExportFixed(
  sodium: Sodium,
  password: string,
  header: { userId: Uint8Array; createdAt: bigint },
  json: string,
  options: { salt?: Uint8Array; nonce?: Uint8Array } = {},
): Uint8Array {
  const kdf = {
    opslimit: PASSWORD_KDF.opslimit,
    memlimit: PASSWORD_KDF.memlimit,
    salt: options.salt ?? sodium.randombytes_buf(16),
  }
  const headerBytes = encode(exportSchema, { ...header, ...kdf })
  const sealed = aeadEncrypt(
    sodium,
    passwordWrapKey(sodium, password, kdf, 'export'),
    encodeText(json),
    headerBytes,
    options.nonce,
  )
  const length = new Uint8Array(4)
  new DataView(length.buffer).setUint32(0, headerBytes.length)
  return concatBytes(
    EXPORT_MAGIC,
    length,
    headerBytes,
    sealed.nonce,
    sealed.ciphertext,
  )
}

/** Seals an export file with the password, a fresh salt and a fresh nonce. */
export function sealExport(
  sodium: Sodium,
  password: string,
  header: { userId: Uint8Array; createdAt: bigint },
  json: string,
): Uint8Array {
  return sealExportFixed(sodium, password, header, json)
}
