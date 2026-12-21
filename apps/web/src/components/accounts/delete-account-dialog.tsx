import { ConfirmDialog } from '#/components/confirm-dialog'
import type { Persona } from '#/lib/personas/persona'
import { useAccountAction } from './use-account-action'

import { textOf } from '#/lib/text/text'
import accountsText from '#/text/accounts.gen'

const say = textOf(accountsText)
/** Deleting an account (not the first): asked first, as it cannot be undone. */
export function DeleteAccountDialog({
  persona,
  onClose,
  onDelete,
}: {
  persona: Persona | undefined
  onClose: () => void
  onDelete: (persona: Persona) => Promise<void>
}) {
  const action = useAccountAction(onClose)
  return (
    <ConfirmDialog
      confirmLabel={say('delete-account-dialog.confirm-label')}
      error={action.error}
      open={persona !== undefined}
      title={say('delete-account-dialog.title', { value: persona?.name ?? '' })}
      working={action.busy}
      workingLabel={say('delete-account-dialog.working-label')}
      onClose={() => {
        action.reset()
        onClose()
      }}
      onConfirm={() => {
        if (persona) void action.run(() => onDelete(persona))
      }}
    >
      <p>{say('delete-account-dialog.p')}</p>
    </ConfirmDialog>
  )
}
