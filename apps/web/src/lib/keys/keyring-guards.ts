import type { BundleSecrets } from '@shizuku86/e2ee'

import { KeyringError } from './keyring-error'

/** The open keys; KeyringError while they are not open. */
export function requireOpen(held: BundleSecrets | undefined): BundleSecrets {
  if (!held) throw new KeyringError('先にパスワードを入力してください。')
  return held
}

/** The signed-in user's email; KeyringError when not signed in. */
export function requireEmail(email: string | undefined): string {
  if (!email) throw new KeyringError('ログインが必要です。')
  return email
}
