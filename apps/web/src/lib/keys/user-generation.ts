import { KeyringError } from './keyring-error'

import { textOf } from '../text/text'
import keysText from '../../text/keys.gen'

const say = textOf(keysText)
/** Who an operation is for, and the generation it started in. */
export interface Operation {
  user: string
  started: number
}

/**
 * Raised whenever the signed-in user changes. Work started for an earlier
 * user (a slow read, an unlock) checks it after each await and drops its
 * result, so it can never bring back keys or state after a sign-out.
 */
export class UserGeneration {
  private value = 0

  /** The signed-in user changed: everything started before is stale. */
  advance() {
    this.value++
  }

  /** Fixes who an operation is for when it starts. */
  begin(user: string): Operation {
    return { user, started: this.value }
  }

  isCurrent(op: Operation) {
    return op.started === this.value
  }

  /** Throws once the signed-in user changed after `op` started. */
  ensureCurrent(op: Operation) {
    if (!this.isCurrent(op))
      throw new KeyringError(say('user-generation.keyring-error'))
  }
}
