import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { ConfirmDialog } from '#/components/confirm-dialog'
import { Button } from '#/components/ui/button'

/** Deleting the book, confirmed in a window that covers the page. */
export function DeleteBook({
  title,
  deleting,
  error,
  onOpen,
  onConfirm,
}: {
  title: string
  deleting: boolean
  error?: string
  onOpen: () => void
  onConfirm: () => void
}) {
  const [open, setOpen] = useState(false)
  return (
    <section className="mt-12 border-t pt-8">
      <Button
        aria-haspopup="dialog"
        variant="destructive"
        onClick={() => {
          onOpen()
          setOpen(true)
        }}
      >
        <Trash2 /> この本を削除
      </Button>
      <ConfirmDialog
        open={open}
        title="この本を削除しますか？"
        confirmLabel="削除する"
        workingLabel="削除中…"
        working={deleting}
        error={error}
        icon={<Trash2 />}
        onConfirm={onConfirm}
        onClose={() => setOpen(false)}
      >
        <p>
          「{title}
          」の書誌情報と所持情報が削除されます。この操作は元に戻せません。
        </p>
      </ConfirmDialog>
    </section>
  )
}
