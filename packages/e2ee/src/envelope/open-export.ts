import { decode } from '../canonical'
import { checkPasswordKdf } from '../keys'
import { exportSchema } from '../schemas'
import { CryptoFormatError, equalBytes } from '../sodium'
import type { Sodium } from '../sodium'
import { aeadDecrypt } from '../aead'
import { EXPORT_MAGIC } from './export-format'
import type { ExportHeader } from './export-format'
import { passwordWrapKey } from './password-wrap-key'
import { decodeText } from '../text'

/** Opens an export file with the password it was sealed with. */
export function openExport(
  sodium: Sodium,
  password: string,
  file: Uint8Array,
): { userId: Uint8Array; createdAt: bigint; json: string } {
  const fail = (message: string): never => {
    throw new CryptoFormatError(message)
  }
  if (
    file.length < EXPORT_MAGIC.length + 4 ||
    !equalBytes(file.subarray(0, EXPORT_MAGIC.length), EXPORT_MAGIC)
  )
    fail('not an export file')
  let offset = EXPORT_MAGIC.length
  const headerLength = new DataView(
    file.buffer,
    file.byteOffset + offset,
    4,
  ).getUint32(0)
  offset += 4
  if (offset + headerLength + 24 > file.length) fail('export file truncated')
  const headerBytes = file.slice(offset, offset + headerLength)
  offset += headerLength
  const header = decode(exportSchema, headerBytes) as unknown as ExportHeader
  // Settings are checked before Argon2id runs (A.3).
  checkPasswordKdf(header.opslimit, header.memlimit)
  const nonce = file.slice(offset, offset + 24)
  const ciphertext = file.slice(offset + 24)
  const key = passwordWrapKey(sodium, password, header, 'export')
  const plain = aeadDecrypt(sodium, key, ciphertext, headerBytes, nonce)
  return {
    userId: header.userId,
    createdAt: header.createdAt,
    json: decodeText(plain),
  }
}
