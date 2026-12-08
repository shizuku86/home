// Account-level operations of stage 2 (docs/e2ee-design.md 3, 4.7, 4.8, 8.1):
// creating the key bundle, unlocking it, and rewrapping it. The wire format
// is JSON with byte strings in unpadded base64url and u64 values as decimal
// strings; the API stores what it receives and cannot read any of it.

export { fromBase64, toBase64 } from './base64'
export { accountId } from './account-id'
export type {
  WireAccount,
  WireBundle,
  WirePublicKey,
  WireVault,
} from './wire-account'
export { bundleToWire } from './bundle-wire'
export { EMPTY_VAULT } from './account-types'
export type {
  Checkpoint,
  CreatedAccount,
  UnlockedAccount,
} from './account-types'
export { createAccount } from './create-account'
export { checkPublicKeys, ownFingerprint } from './public-keys'
export { unlockAccount } from './unlock-account'
export { reissueRecoveryKey, rewrapWithPassword } from './rewrap'
export { sealNextVault } from './account-vault'
export { encodeSecrets, readVault, unlockWithHeldSecrets } from './held-secrets'
export {
  passkeyPrfSalt,
  sealForPasskey,
  unlockWithPasskey,
} from './passkey-unlock'
export type { WirePasskeyUnlock } from './passkey-unlock'
