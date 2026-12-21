import type { Checkpoint, WireAccount } from '@shizuku86/e2ee'

import { loadCrypto } from '../crypto'
import { deriveLogin } from '../login/password-login'
import { KeyringError } from './keyring-error'
import { unlockMessage } from './unlock-message'

import { textOf } from '../text/text'
import keysText from '../../text/keys.gen'

const say = textOf(keysText)
// Opening the keys with what the user typed. A wrong value, or a server
// serving older or altered state, is said for the user (unlockMessage).

/** Opens the keys with the login password, and gives the login it derives. */
export async function openWithPassword(
  user: string,
  wire: WireAccount,
  email: string,
  password: string,
  checkpoint: () => Checkpoint,
) {
  const { e2ee, sodium } = await loadCrypto()
  const derived = await deriveLogin(email, password)
  try {
    const result = e2ee.unlockAccount(
      sodium,
      user,
      wire,
      { password: derived.unlock },
      checkpoint(),
    )
    return { result, derived }
  } catch (cause) {
    throw new KeyringError(unlockMessage(cause))
  }
}

/** Opens the keys with the recovery key. */
export async function openWithRecoveryKey(
  user: string,
  wire: WireAccount,
  recoveryKey: string,
  checkpoint: () => Checkpoint,
) {
  const { e2ee, sodium } = await loadCrypto()
  try {
    return e2ee.unlockAccount(sodium, user, wire, { recoveryKey }, checkpoint())
  } catch (cause) {
    throw new KeyringError(
      unlockMessage(cause, say('open-with-typed-secret.unlock-message')),
    )
  }
}
