// Wrapping formats of docs/e2ee-design.md appendix A.4, and the audience key
// hand-over of A.2. All use XChaCha20-Poly1305 with a fresh 24-byte nonce.
// The public functions always draw a fresh nonce and salt. The `…Fixed`
// variants take them as arguments for the test vectors only; they are not
// exported from the package (src/index.ts).

export type { BundleRow, BundleSecrets } from './bundle-format'
export {
  sealBundleWithPassword,
  sealBundleWithPasswordFixed,
  sealBundleWithRecovery,
  sealBundleWithRecoveryFixed,
} from './seal-bundle'
export { openBundle } from './open-bundle'
export type { OpenBundleExpectation } from './open-bundle'
export { openVault, sealVault, sealVaultFixed } from './vault'
export type { OpenVaultExpectation, VaultHeader } from './vault'
export { sealExport, sealExportFixed } from './seal-export'
export { openExport } from './open-export'
export { verifyAudienceStatement } from './audience-statement'
export type {
  AudienceStatement,
  SignedAudienceStatement,
} from './audience-statement'
export type { AudienceKeyGrant } from './audience-key-grant'
export { grantAudienceKey } from './grant-audience-key'
export { acceptAudienceKey } from './accept-audience-key'
