import { ConfirmDialog } from '#/components/confirm-dialog'
import type { Persona } from '#/lib/personas/persona'
import { useAccountAction } from './use-account-action'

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
      confirmLabel="削除する"
      error={action.error}
      open={persona !== undefined}
      title={`${persona?.name ?? ''} を削除`}
      working={action.busy}
      workingLabel="削除中…"
      onClose={() => {
        action.reset()
        onClose()
      }}
      onConfirm={() => {
        if (persona) void action.run(() => onDelete(persona))
      }}
    >
      <p>
        このアカウントのフォローとフォロワー、このアカウントで見せていた本棚などが消えます。記録（蔵書や睡眠など）は消えません。元に戻せません。
      </p>
    </ConfirmDialog>
  )
}
