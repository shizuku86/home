// Shared cryptographic building blocks for end-to-end encryption
// (docs/e2ee-design.md, stage 1). Nothing here is used by a page or the API
// yet; later stages build on these formats.
export * from './account'
export * from './invite'
export * from './items'
export * from './store'
export * from './persona'
export * from './canonical'
// The `…Fixed` sealing variants (fixed nonces for test vectors) are left out.
export {
  acceptAudienceKey,
  grantAudienceKey,
  openBundle,
  openExport,
  openVault,
  sealBundleWithPassword,
  sealBundleWithRecovery,
  sealExport,
  sealVault,
  verifyAudienceStatement,
} from './envelope'
export type {
  AudienceKeyGrant,
  AudienceStatement,
  BundleRow,
  BundleSecrets,
  OpenBundleExpectation,
  OpenVaultExpectation,
  SignedAudienceStatement,
  VaultHeader,
} from './envelope'
export * from './keys'
export * from './schemas'
export { CryptoFormatError, loadSodium } from './sodium'
export type { Sodium } from './sodium'
