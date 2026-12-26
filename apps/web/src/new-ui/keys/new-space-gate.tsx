import { useKeyring } from '#/lib/keys/keyring-context'
import type { SpaceRoute } from '#/lib/sealed-space/space-route'
import { KeysRecovery, KeysSetup } from '../settings/key-states'
import { NewUnlockForm } from './new-unlock-form'

import { textOf } from '#/lib/text/text'
import newKeysText from '#/text/new-keys.gen'

const say = textOf(newKeysText)

/**
 * Shows a kind of records only once they are open: a note while they
 * open, with the keys closed the password, and the very first time, the
 * keys made; a forgotten password is replaced with the recovery key.
 */
export function NewSpaceGate<TEngine>({
  route,
  name,
  opening,
  children,
}: {
  route: SpaceRoute<TEngine>
  /** What is shown once open, such as ひとりごと. */
  name: string
  /** Shown while they open, such as 投稿を開いています…. */
  opening: string
  children: React.ReactNode
}) {
  const status = route.useStatus()
  const keyring = useKeyring()
  if (status === 'opening')
    return (
      <p role="status" className="px-4 py-12 text-center text-n-muted">
        {opening}
      </p>
    )
  if (status !== 'locked') return children
  return (
    <section className="px-4 py-8">
      <h2 className="text-n-lg font-bold">{say('title', { name })}</h2>
      {keyring.status === 'locked' && <NewUnlockForm />}
      {/* The very first time, the keys are made here (with the password
          just signed up with, without asking). */}
      {keyring.status === 'not-set-up' && <KeysSetup />}
      {keyring.status === 'locked' && <KeysRecovery />}
    </section>
  )
}
