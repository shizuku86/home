import { KeySetup } from '#/components/key-forms/key-setup'
import { KeyUnlock } from '#/components/key-forms/key-unlock'
import { PageLoading } from '#/components/loading'
import { useKeyring } from '#/lib/keys/keyring-context'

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
      return <PageLoading label="確認中…" />
    case 'error':
      return (
        <p className="mt-6 text-sm text-destructive" role="alert">
          {keyring.error}
        </p>
      )
    case 'not-set-up':
      return <KeySetup />
    default:
      return <KeyUnlock />
  }
}
