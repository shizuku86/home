import type { BundleSecrets } from '@shizuku86/e2ee'

import { KeyringError } from './keyring-error'

import { textOf } from '../text/text'
import keysText from '../../text/keys.gen'

const say = textOf(keysText)
/** The open keys; KeyringError while they are not open. */
export function requireOpen(held: BundleSecrets | undefined): BundleSecrets {
  if (!held) throw new KeyringError(say('keyring-guards.keyring-error'))
  return held
}

/** The signed-in user's email; KeyringError when not signed in. */
export function requireEmail(email: string | undefined): string {
  if (!email) throw new KeyringError(say('keyring-guards.keyring-error-2'))
  return email
}
