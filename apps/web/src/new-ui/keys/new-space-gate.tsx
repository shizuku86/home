import { Link } from '@tanstack/react-router'

import { useKeyring } from '#/lib/keys/keyring-context'
import type { SpaceRoute } from '#/lib/sealed-space/space-route'
import { newButtonLook } from '../new-button-look'
import { KeysSetup } from '../settings/key-states'
import { NewUnlockForm } from './new-unlock-form'

import { textOf } from '#/lib/text/text'
import newKeysText from '#/text/new-keys.gen'

const say = textOf(newKeysText)

/**
 * Shows a kind of records only once they are open: a note while they
 * open, with the keys closed the password, and the very first time, the
 * keys made. Forgetting the password is left to the old page (`current`).
 */
export function NewSpaceGate<TEngine>({
  route,
  name,
  opening,
  current,
  children,
}: {
  route: SpaceRoute<TEngine>
  /** What is shown once open, such as ひとりごと. */
  name: string
  /** Shown while they open, such as 投稿を開いています…. */
  opening: string
  /** The current page of the same records. */
  current:
    | '/old/monologue'
    | '/old/library'
    | '/old/routine'
    | '/old/items'
    | '/old/meals'
    | '/old/quotes'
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
      <div className="mt-6 border-t border-n-line pt-4">
        <p className="text-n-sm text-n-muted">{say('elsewhere')}</p>
        <Link
          to={current}
          className={newButtonLook('secondary', 'mt-3 h-9 px-4 text-n-sm')}
        >
          {say('elsewhere-link', { name })}
        </Link>
      </div>
    </section>
  )
}
