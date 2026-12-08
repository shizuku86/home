// The account as the API stores and returns it. Byte strings are unpadded
// base64url and u64 values decimal strings; the API cannot read any of it.

export interface WireBundle {
  /** Set by the server on read; a bundle replacement names the one it read. */
  revision?: string
  kind: number
  kdf: number
  opslimit: string
  memlimit: string
  salt: string
  nonce: string
  ciphertext: string
}

export interface WireVault {
  version: string
  nonce: string
  ciphertext: string
}

export interface WireAccount {
  keyVersion: string
  signingPublicKey: string
  receivingPublicKey: string
  createdAt: string
  signature: string
  bundles: WireBundle[]
  vault: WireVault
}

/** The public half of an account's keys, as the API returns them. */
export type WirePublicKey = Pick<
  WireAccount,
  | 'keyVersion'
  | 'signingPublicKey'
  | 'receivingPublicKey'
  | 'createdAt'
  | 'signature'
>
