import { useId } from 'react'
import { inputClassName } from '#/components/auth-card'
import { Button } from '#/components/ui/button'
import { Dialog } from '#/components/ui/dialog'
import { FormAlert } from '#/components/form-alert'

import { textOf } from '#/lib/text/text'
import securityText from '#/text/security.gen'

const say = textOf(securityText)
/**
 * Names a passkey: a new one right after it is added, or one renamed.
 * Closing it keeps the name it had; it cannot be closed while saving.
 */
export function PasskeyNameDialog({
  open,
  name,
  busy,
  error,
  onNameChange,
  onSave,
  onClose,
}: {
  open: boolean
  name: string
  busy: boolean
  /** Why the name was not saved; the passkey itself is kept. */
  error?: string
  onNameChange: (name: string) => void
  onSave: () => void
  onClose: () => void
}) {
  const formId = useId()
  return (
    <Dialog
      description={say('passkey-name-dialog.description')}
      footer={
        <Button disabled={busy || !name.trim()} form={formId} type="submit">
          {say('passkey-name-dialog.button')}
        </Button>
      }
      open={open}
      title={say('passkey-name-dialog.title')}
      onClose={() => {
        if (!busy) onClose()
      }}
    >
      <form
        id={formId}
        onSubmit={(event) => {
          event.preventDefault()
          onSave()
        }}
      >
        <label className="text-sm font-medium" htmlFor={`${formId}-name`}>
          {say('passkey-name-dialog.label')}
        </label>
        <input
          autoFocus
          className={`${inputClassName} mt-1.5`}
          disabled={busy}
          id={`${formId}-name`}
          maxLength={64}
          placeholder={say('passkey-name-dialog.placeholder')}
          value={name}
          onChange={(event) => onNameChange(event.target.value)}
        />
        <FormAlert className="mt-3" message={error} />
      </form>
    </Dialog>
  )
}
