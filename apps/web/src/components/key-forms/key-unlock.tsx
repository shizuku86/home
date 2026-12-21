import { useState } from 'react'
import type { FormEvent } from 'react'
import { Button } from '#/components/ui/button'
import { errorText } from '#/lib/error-text'
import { useKeyring } from '#/lib/keys/keyring-context'
import { FormAlert } from '#/components/form-alert'
import { LoginPasswordField } from './login-password-field'
import { RecoveryDialog } from './recovery-dialog'

import { textOf } from '#/lib/text/text'
import keyFormsText from '#/text/key-forms.gen'

const say = textOf(keyFormsText)
// The forms behind the encryption (docs/e2ee-design.md stage 2). The user
// never handles keys: the login password opens them (2.5), and these forms
// ask for it only when this tab did not just sign in with it (a passkey
// login on a new device). The words stay plain: no "keys" on screen.

/**
 * Asks for the login password. A forgotten one is handled in its own
 * window, so each button here always does the same thing.
 */
export function KeyUnlock() {
  const keyring = useKeyring()
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string>()
  const [recovering, setRecovering] = useState(false)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setMessage(undefined)
    try {
      await keyring.unlock(password)
    } catch (cause) {
      setMessage(errorText(cause))
      setBusy(false)
    }
  }
  return (
    <section className="mt-8 rounded-2xl border p-6">
      <h2 className="font-semibold">{say('key-setup.h2')}</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        {say('key-unlock.p')}
      </p>
      <form className="mt-6 space-y-4" onSubmit={submit}>
        <LoginPasswordField value={password} onChange={setPassword} />
        <FormAlert message={message} />
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={busy}>
            {busy ? say('key-setup.button') : say('key-setup.button-2')}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={() => setRecovering(true)}
          >
            {say('key-unlock.button')}
          </Button>
        </div>
      </form>
      <RecoveryDialog open={recovering} onClose={() => setRecovering(false)} />
    </section>
  )
}
