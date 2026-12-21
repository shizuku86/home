import { Dialog } from '#/components/ui/dialog'
import type { ListedBook } from '#/lib/library-cache'
import { BulkEditForm } from './bulk-edit-form'

import { textOf } from '#/lib/text/text'
import bookBulkEditText from '#/text/book-bulk-edit.gen'

const say = textOf(bookBulkEditText)
/**
 * One setting at a time, applied to every chosen book. The window stays
 * open afterwards, so another setting can follow for the same books.
 */
export function BookBulkEditDialog({
  books,
  open,
  selectedIds,
  onClose,
}: {
  books: ListedBook[]
  open: boolean
  selectedIds: ReadonlySet<string>
  onClose: () => void
}) {
  return (
    <Dialog
      description={say('bulk-edit-dialog.description', {
        size: selectedIds.size,
      })}
      open={open}
      title={say('bulk-edit-bar.button')}
      onClose={onClose}
    >
      <BulkEditForm books={books} selectedIds={selectedIds} />
    </Dialog>
  )
}
