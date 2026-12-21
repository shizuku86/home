import { useId, useState } from 'react'
import type { FormEvent } from 'react'
import { inputClassName } from '#/components/auth-card'
import { Button } from '#/components/ui/button'
import { Dialog } from '#/components/ui/dialog'
import { errorText } from '#/lib/error-text'
import { useKeyring } from '#/lib/keys/keyring-context'
import { FormAlert } from '#/components/form-alert'
import { LoginPasswordField } from './login-password-field'

import { textOf } from '#/lib/text/text'
import keyFormsText from '#/text/key-forms.gen'

const say = textOf(keyFormsText)
/**
 * For a forgotten password: the key kept for it and the password now set.
 * Its own window, so the password form behind never changes its buttons.
 * It cannot be closed while checking.
 */
export function RecoveryDialog({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  const keyring = useKeyring()
  const formId = useId()
  const [recoveryKey, setRecoveryKey] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string>()

  function close() {
    if (busy) return
    setRecoveryKey('')
    setPassword('')
    setMessage(undefined)
    onClose()
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setMessage(undefined)
    try {
      // Opened: the page behind changes, and this window with it.
      await keyring.recover(recoveryKey, password)
    } catch (cause) {
      setMessage(errorText(cause))
      setBusy(false)
    }
  }

  return (
    <Dialog
      description={say('recovery-dialog.description')}
      footer={
        <Button disabled={busy} form={formId} type="submit">
          {busy ? say('key-setup.button') : say('key-setup.button-2')}
        </Button>
      }
      open={open}
      title={say('recovery-dialog.title')}
      onClose={close}
    >
      <form className="space-y-4" id={formId} onSubmit={submit}>
        <label className="block space-y-1.5 text-sm font-medium">
          {say('recovery-dialog.label')}
          <input
            autoComplete="off"
            className={`${inputClassName} font-mono`}
            required
            value={recoveryKey}
            onChange={(e) => setRecoveryKey(e.target.value)}
          />
        </label>
        <LoginPasswordField
          label={say('recovery-dialog.label-2')}
          value={password}
          onChange={setPassword}
        />
        <FormAlert message={message} />
      </form>
    </Dialog>
  )
}
