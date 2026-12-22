import { useState } from 'react'
import { Link } from '@tanstack/react-router'

import { errorText } from '#/lib/error-text'
import { useKeyring } from '#/lib/keys/keyring-context'
import type { SpaceRoute } from '#/lib/sealed-space/space-route'
import { newButtonLook } from '../new-button-look'
import { NewButton } from '../new-button'
import { newFieldLook } from '../new-field-look'

import { textOf } from '#/lib/text/text'
import newKeysText from '#/text/new-keys.gen'

const say = textOf(newKeysText)

/**
 * Shows a kind of records only once they are open: a note while they
 * open, and with the keys closed, the password. Forgetting it, or making
 * the keys the very first time, is left to the current page (`current`),
 * which has both.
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
  current: '/monologue' | '/library'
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
      {keyring.status === 'locked' && <Unlock />}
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

function Unlock() {
  const keyring = useKeyring()
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  return (
    <>
      <p className="mt-1 text-n-muted">{say('note')}</p>
      <form
        className="mt-4 flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault()
          setBusy(true)
          setMessage('')
          keyring.unlock(password).catch((cause: unknown) => {
            setMessage(errorText(cause))
            setBusy(false)
          })
        }}
      >
        <label className="flex flex-col gap-1 font-bold">
          {say('field')}
          <input
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className={newFieldLook}
          />
        </label>
        {message && (
          <p role="alert" className="text-n-sm text-n-danger">
            {message}
          </p>
        )}
        <NewButton type="submit" disabled={busy} className="self-start">
          {busy ? say('sending') : say('send')}
        </NewButton>
      </form>
    </>
  )
}
