import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Button } from '#/components/ui/button'
import { errorText } from '#/lib/error-text'
import { useKeyring } from '#/lib/keys/keyring-context'
import { loginFor } from '#/lib/login/password-login'
import { FormAlert } from '#/components/form-alert'
import { LoginPasswordField } from './login-password-field'

import { textOf } from '#/lib/text/text'
import keyFormsText from '#/text/key-forms.gen'

const say = textOf(keyFormsText)
/**
 * Creates the keys. Right after a password login (or sign-up) in this tab
 * nothing is asked; otherwise the login password, once.
 */
export function KeySetup() {
  const keyring = useKeyring()
  const userId = keyring.authUserId
  const known = userId ? loginFor(userId) !== undefined : false
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(known)
  const [message, setMessage] = useState<string>()
  const started = useRef(false)
  const setup = async (value?: string) => {
    // Checking a typed password remembers it, which makes the login
    // known: the effect below must not create the keys a second time.
    started.current = true
    setBusy(true)
    setMessage(undefined)
    try {
      // The recovery key is made later, in the settings, if wanted.
      await (await keyring.prepareSetup(value)).commit()
    } catch (cause) {
      setMessage(errorText(cause))
      setBusy(false)
    }
  }
  const setupRef = useRef(setup)
  setupRef.current = setup
  useEffect(() => {
    if (!known || started.current) return
    started.current = true
    void setupRef.current()
  }, [known])
  if (known && busy)
    return (
      <p className="mt-8 text-sm text-muted-foreground" role="status">
        {say('key-setup.p')}
      </p>
    )
  return (
    <section className="mt-8 rounded-2xl border p-6">
      <h2 className="font-semibold">{say('key-setup.h2')}</h2>
      <form
        className="mt-4 space-y-4"
        onSubmit={(event: FormEvent<HTMLFormElement>) => {
          event.preventDefault()
          void setup(password)
        }}
      >
        <LoginPasswordField value={password} onChange={setPassword} />
        <FormAlert message={message} />
        <Button type="submit" disabled={busy}>
          {busy ? say('key-setup.button') : say('key-setup.button-2')}
        </Button>
      </form>
    </section>
  )
}
