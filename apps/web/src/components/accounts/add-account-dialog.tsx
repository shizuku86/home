import { useState } from 'react'

import { inputClassName } from '#/components/auth-card'
import { Button } from '#/components/ui/button'
import { Dialog } from '#/components/ui/dialog'
import { handlePattern } from '#/lib/personas/persona'
import { maxNameLength } from '#/lib/profile/profile-api'
import { HandleField } from './handle-field'
import { useAccountAction } from './use-account-action'
import { FormAlert } from '#/components/form-alert'

import { textOf } from '#/lib/text/text'
import accountsText from '#/text/accounts.gen'

const say = textOf(accountsText)
/** A new account: its name and ID. */
export function AddAccountDialog({
  open,
  onClose,
  onAdd,
}: {
  open: boolean
  onClose: () => void
  onAdd: (input: { name: string; handle: string }) => Promise<void>
}) {
  const [name, setName] = useState('')
  const [handle, setHandle] = useState('')
  const close = () => {
    setName('')
    setHandle('')
    action.reset()
    onClose()
  }
  const action = useAccountAction(close)
  const valid = name.trim() !== '' && handlePattern.test(handle)
  return (
    <Dialog
      open={open}
      title={say('add-account-dialog.title')}
      onClose={() => {
        if (!action.busy) close()
      }}
      footer={
        <Button
          disabled={!valid || action.busy}
          form="add-account"
          type="submit"
        >
          {action.busy
            ? say('add-account-dialog.button')
            : say('add-account-dialog.button-2')}
        </Button>
      }
    >
      <form
        className="grid gap-4"
        id="add-account"
        onSubmit={(event) => {
          event.preventDefault()
          if (valid) void action.run(() => onAdd({ name: name.trim(), handle }))
        }}
      >
        <label className="grid gap-1 text-sm font-medium">
          {say('add-account-dialog.label')}
          <input
            className={inputClassName}
            maxLength={maxNameLength}
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <HandleField value={handle} onChange={setHandle} />
        <FormAlert message={action.error} />
      </form>
    </Dialog>
  )
}
