export type UserKeyRow = {
  key_version: number
  signing_public: string
  receiving_public: string
  certificate_created_at: number
  signature: string
}
export type BundleRow = {
  revision: number
  kind: number
  kdf: number
  opslimit: number
  memlimit: number
  salt: string
  nonce: string
  ciphertext: string
}
export type VaultRow = { version: number; nonce: string; ciphertext: string }
