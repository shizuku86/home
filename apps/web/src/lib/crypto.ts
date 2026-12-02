import type * as E2eeModule from '@shizuku86/e2ee'
import type { Sodium } from '@shizuku86/e2ee'

// libsodium is loaded only when a page needs it, so other pages stay light.

type E2ee = typeof E2eeModule
let loading: Promise<{ e2ee: E2ee; sodium: Sodium }> | undefined
export function loadCrypto() {
  loading ??= import('@shizuku86/e2ee').then(async (e2ee) => ({
    e2ee,
    sodium: await e2ee.loadSodium(),
  }))
  return loading
}
