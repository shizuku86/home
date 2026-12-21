import { useState } from 'react'
import { Trash2 } from 'lucide-react'

import { ConfirmDialog } from '#/components/confirm-dialog'
import { Button } from '#/components/ui/button'

import { textOf } from '#/lib/text/text'
import recordsText from '#/text/records.gen'

const say = textOf(recordsText)
/**
 * Deleting one record, confirmed in a window that covers the page. A
 * failure keeps the window open, to try again.
 */
export function DeleteRecord({
  name,
  busy,
  onDelete,
}: {
  /** The record as the page names it: `12/7（日）23:40の睡眠記録`. */
  name: string
  busy: boolean
  /** Deletes it: true once deleted. */
  onDelete: () => Promise<boolean>
}) {
  const [open, setOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [failed, setFailed] = useState(false)
  return (
    <>
      <Button
        aria-haspopup="dialog"
        aria-label={say('delete-record.aria-label', { name })}
        disabled={busy}
        variant="outline"
        onClick={() => {
          setFailed(false)
          setOpen(true)
        }}
      >
        <Trash2 /> {say('delete-record.button')}
      </Button>
      <ConfirmDialog
        open={open}
        title={say('delete-record.title', { name })}
        confirmLabel={say('delete-record.confirm-label')}
        workingLabel={say('delete-record.working-label')}
        working={deleting}
        error={failed ? say('delete-record.error') : undefined}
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
        <p>
          {name}
          {say('delete-record.p')}
        </p>
      </ConfirmDialog>
    </>
  )
}
