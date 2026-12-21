import type { BundleSecrets } from '@shizuku86/e2ee'

import { loadCrypto } from '../crypto'
import { holdKeys, releaseHeldKeys } from '../device-keys'
import { declineHolding, holdingDeclined } from './holding-choice'
import { KeyringError } from './keyring-error'
import { requireOpen } from './keyring-guards'
import type { Operation, UserGeneration } from './user-generation'

import { textOf } from '../text/text'
import keysText from '../../text/keys.gen'

const say = textOf(keysText)
/**
 * Keeps the open keys on this device, unless the user declined (4.7).
 * `show` gets whether they are kept now, while `op` is still current.
 */
export async function keepOnDevice(
  generation: UserGeneration,
  op: Operation,
  open: BundleSecrets,
  show: (holding: boolean) => void,
) {
  if (holdingDeclined(op.user)) {
    // Another tab may have stopped keeping meanwhile: show the truth.
    if (generation.isCurrent(op)) show(false)
    return
  }
  try {
    const { e2ee } = await loadCrypto()
    const kept = await holdKeys(op.user, e2ee.encodeSecrets(open), () =>
      generation.isCurrent(op),
    )
    if (generation.isCurrent(op)) show(kept)
  } catch {
    // Storage blocked: the login password is asked for next time.
  }
}

/**
 * The user's choice to keep the keys on this device or not (4.7). Returns
 * whether they are kept now; throws when that could not be done.
 */
export async function changeHolding(
  generation: UserGeneration,
  op: Operation,
  hold: boolean,
  held: BundleSecrets | undefined,
): Promise<boolean> {
  declineHolding(op.user, !hold)
  if (!hold) {
    try {
      await releaseHeldKeys(op.user)
    } catch {
      throw new KeyringError(say('keep-on-device.keyring-error'))
    }
    return false
  }
  const open = requireOpen(held)
  const { e2ee } = await loadCrypto()
  generation.ensureCurrent(op)
  const kept = await holdKeys(op.user, e2ee.encodeSecrets(open), () =>
    generation.isCurrent(op),
  )
  generation.ensureCurrent(op)
  if (!kept) throw new KeyringError(say('keep-on-device.keyring-error-2'))
  return true
}
