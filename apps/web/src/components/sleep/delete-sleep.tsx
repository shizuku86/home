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
  /** Deletes it: true once deleted. The window stays open on a failure. */
  onDelete: () => Promise<boolean>
}) {
  const [open, setOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [failed, setFailed] = useState(false)
  return (
    <>
      <Button
        aria-haspopup="dialog"
        aria-label={`${label}の睡眠記録を削除`}
        disabled={busy}
        variant="outline"
        onClick={() => {
          setFailed(false)
          setOpen(true)
        }}
      >
        <Trash2 /> 削除
      </Button>
      <ConfirmDialog
        open={open}
        title="この睡眠記録を削除しますか？"
        confirmLabel="削除する"
        workingLabel="削除中…"
        working={deleting}
        error={
          failed
            ? '削除できませんでした。もう一度お試しいただくか、閉じて一覧を更新してください。'
            : undefined
        }
        icon={<Trash2 />}
        onConfirm={() => {
          setDeleting(true)
          setFailed(false)
          void onDelete().then((deleted) => {
            setDeleting(false)
            if (deleted) setOpen(false)
            else setFailed(true)
          })
        }}
        onClose={() => setOpen(false)}
      >
        <p>{label}の睡眠記録が削除されます。この操作は元に戻せません。</p>
      </ConfirmDialog>
    </>
  )
}
