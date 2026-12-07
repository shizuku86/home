import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { Button } from '#/components/ui/button'
import { Dialog } from '#/components/ui/dialog'

/**
 * Deleting the book, confirmed in a window that covers the page, so the
 * button cannot be pressed twice into a deletion.
 */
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
      <Dialog
        footer={
          <Button variant="destructive" onClick={onConfirm} disabled={deleting}>
            <Trash2 /> {deleting ? '削除中…' : '削除する'}
          </Button>
        }
        open={open}
        title="この本を削除しますか？"
        onClose={() => {
          if (!deleting) setOpen(false)
        }}
      >
        <p className="text-sm leading-6">
          「{title}
          」の書誌情報と所持情報が削除されます。この操作は元に戻せません。
        </p>
        {error && (
          <p className="mt-3 text-sm text-destructive" role="alert">
            {error}
          </p>
        )}
      </Dialog>
    </section>
  )
}
