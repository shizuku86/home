import { KeySetup } from '#/components/key-forms/key-setup'
import { KeyUnlock } from '#/components/key-forms/key-unlock'
import { PageLoading } from '#/components/loading'
import { useKeyring } from '#/lib/keys/keyring-context'
import { FormAlert } from '#/components/form-alert'

import { textOf } from '#/lib/text/text'
import clockText from '#/text/clock.gen'

const say = textOf(clockText)
/**
 * The alarms and timers are kept with the user's keys: shown once they are
 * open, and the password (or, the first time, making the keys) before.
 */
export function KeysGate({ children }: { children: React.ReactNode }) {
  const keyring = useKeyring()
  switch (keyring.status) {
    case 'unlocked':
      return children
    case 'loading':
      return <PageLoading label={say('keys-gate.label')} />
    case 'error':
      return <FormAlert className="mt-6" message={keyring.error} />
    case 'not-set-up':
      return <KeySetup />
    default:
      return <KeyUnlock />
  }
}
