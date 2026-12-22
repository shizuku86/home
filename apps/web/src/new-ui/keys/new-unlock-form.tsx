import { useState } from 'react'

import { errorText } from '#/lib/error-text'
import { useKeyring } from '#/lib/keys/keyring-context'
import { NewButton } from '../new-button'
import { newFieldLook } from '../new-field-look'

import { textOf } from '#/lib/text/text'
import newKeysText from '#/text/new-keys.gen'

const say = textOf(newKeysText)

/** Opens the keys with the password. */
export function NewUnlockForm() {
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
