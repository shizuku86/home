import { useState } from 'react'
import { Trash2 } from 'lucide-react'

import { ConfirmDialog } from '#/components/confirm-dialog'
import { Button } from '#/components/ui/button'

/** Deleting one sleep record, confirmed in a window that covers the page. */
export function DeleteSleep({
  label,
  busy,
  onDelete,
}: {
  /** The record as the card names it: `12/7（日）23:40`. */
  label: string
  busy: boolean
  /** Deletes it; the window closes once it is done, or has failed. */
  onDelete: () => Promise<unknown>
}) {
  const [open, setOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  return (
    <>
      <Button
        aria-haspopup="dialog"
        aria-label={`${label}の睡眠記録を削除`}
        disabled={busy}
        variant="outline"
        onClick={() => setOpen(true)}
      >
        <Trash2 /> 削除
      </Button>
      <ConfirmDialog
        open={open}
        title="この睡眠記録を削除しますか？"
        confirmLabel="削除する"
        workingLabel="削除中…"
        working={deleting}
        icon={<Trash2 />}
        onConfirm={() => {
          setDeleting(true)
          void onDelete().finally(() => {
            setDeleting(false)
            setOpen(false)
          })
        }}
        onClose={() => setOpen(false)}
      >
        <p>{label}の睡眠記録が削除されます。この操作は元に戻せません。</p>
      </ConfirmDialog>
    </>
  )
}
