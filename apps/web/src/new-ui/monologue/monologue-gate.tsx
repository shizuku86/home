import { useState } from 'react'
import { Link } from '@tanstack/react-router'

import { errorText } from '#/lib/error-text'
import { useKeyring } from '#/lib/keys/keyring-context'
import { monologueRoute } from '#/lib/monologue/monologue-route'
import { newButtonLook } from '../new-button-look'
import { NewButton } from '../new-button'
import { newFieldLook } from './new-field-look'

import { textOf } from '#/lib/text/text'
import newMonologueText from '#/text/new-monologue.gen'

const say = textOf(newMonologueText)

/**
 * Shows the posts only once they are open: a note while they open, and
 * with the keys closed, the password. Forgetting it, or making the keys
 * the very first time, is left to the current page, which has both.
 */
export function MonologueGate({ children }: { children: React.ReactNode }) {
  const status = monologueRoute.useStatus()
  const keyring = useKeyring()
  if (status === 'opening')
    return (
      <p role="status" className="px-4 py-12 text-center text-n-muted">
        {say('opening')}
      </p>
    )
  if (status === 'locked')
    return keyring.status === 'locked' ? <Unlock /> : <Elsewhere />
  return children
}

function Unlock() {
  const keyring = useKeyring()
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  return (
    <section className="px-4 py-8">
      <h2 className="text-n-lg font-bold">{say('unlock.title')}</h2>
      <p className="mt-1 text-n-muted">{say('unlock.note')}</p>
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
          {say('unlock.field')}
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
          {busy ? say('unlock.sending') : say('unlock.send')}
        </NewButton>
      </form>
      <ElsewhereNote />
    </section>
  )
}

function Elsewhere() {
  return (
    <section className="px-4 py-8">
      <h2 className="text-n-lg font-bold">{say('unlock.title')}</h2>
      <ElsewhereNote />
    </section>
  )
}

function ElsewhereNote() {
  return (
    <div className="mt-6 border-t border-n-line pt-4">
      <p className="text-n-sm text-n-muted">{say('unlock.elsewhere')}</p>
      <Link
        to="/monologue"
        className={newButtonLook('secondary', 'mt-3 h-9 px-4 text-n-sm')}
      >
        {say('unlock.elsewhere-link')}
      </Link>
    </div>
  )
}
