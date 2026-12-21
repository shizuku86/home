import { useState } from 'react'

import { Button } from '#/components/ui/button'
import { Dialog } from '#/components/ui/dialog'
import { handlePattern } from '#/lib/personas/persona'
import type { Persona } from '#/lib/personas/persona'
import { HandleField } from './handle-field'
import { useAccountAction } from './use-account-action'
import { FormAlert } from '#/components/form-alert'

import { textOf } from '#/lib/text/text'
import accountsText from '#/text/accounts.gen'

const say = textOf(accountsText)
/** A new ID for an account. */
export function HandleDialog({
  persona,
  onClose,
  onSave,
}: {
  persona: Persona | undefined
  onClose: () => void
  onSave: (persona: Persona, handle: string) => Promise<void>
}) {
  const [handle, setHandle] = useState('')
  const [shownFor, setShownFor] = useState<string>()
  // Starts from the account's current ID each time it opens.
  if (persona && shownFor !== persona.id) {
    setShownFor(persona.id)
    setHandle(persona.handle)
  }
  const close = () => {
    setShownFor(undefined)
    action.reset()
    onClose()
  }
  const action = useAccountAction(close)
  const valid = handlePattern.test(handle) && handle !== persona?.handle
  return (
    <Dialog
      open={persona !== undefined}
      title={say('handle-dialog.title', { value: persona?.name ?? '' })}
      onClose={() => {
        if (!action.busy) close()
      }}
      footer={
        <Button
          disabled={!valid || action.busy}
          form="change-handle"
          type="submit"
        >
          {action.busy
            ? say('handle-dialog.button')
            : say('handle-dialog.button-2')}
        </Button>
      }
    >
      <form
        className="grid gap-4"
        id="change-handle"
        onSubmit={(event) => {
          event.preventDefault()
          if (persona && valid) void action.run(() => onSave(persona, handle))
        }}
      >
        <HandleField value={handle} onChange={setHandle} />
        <FormAlert message={action.error} />
      </form>
    </Dialog>
  )
}
