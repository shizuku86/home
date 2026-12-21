import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { ConfirmDialog } from '#/components/confirm-dialog'
import { Button } from '#/components/ui/button'

import { textOf } from '#/lib/text/text'
import bookDetailText from '#/text/book-detail.gen'

const say = textOf(bookDetailText)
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
        <Trash2 /> {say('delete-book.button')}
      </Button>
      <ConfirmDialog
        open={open}
        title={say('delete-book.title')}
        confirmLabel={say('delete-book.confirm-label')}
        workingLabel={say('delete-book.working-label')}
        working={deleting}
        error={error}
        icon={<Trash2 />}
        onConfirm={onConfirm}
        onClose={() => setOpen(false)}
      >
        <p>{say('delete-book.p', { title })}</p>
      </ConfirmDialog>
    </section>
  )
}
