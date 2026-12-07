import { Dialog } from '#/components/ui/dialog'
import type { ListedBook } from '#/lib/library-cache'
import { BulkEditForm } from './bulk-edit-form'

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
      description={`選択中の${selectedIds.size}冊に、同じ設定をまとめて適用します。`}
      open={open}
      title="まとめて設定"
      onClose={onClose}
    >
      <BulkEditForm books={books} selectedIds={selectedIds} />
    </Dialog>
  )
}
