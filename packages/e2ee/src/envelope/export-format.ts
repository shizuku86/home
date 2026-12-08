/**
 * The first bytes of an encrypted export file (A.4). Then come the header's
 * length (4 bytes, big-endian), the header, the 24-byte nonce and the
 * ciphertext.
 */
export const EXPORT_MAGIC = new TextEncoder().encode('S86EXP1\n')

/** The export file's header (A.2 `export`), as decoded. */
export interface ExportHeader {
  userId: Uint8Array
  createdAt: bigint
  opslimit: bigint
  memlimit: bigint
  salt: Uint8Array
}
