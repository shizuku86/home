import { PencilLine } from 'lucide-react'

import { Button } from '#/components/ui/button'

import { textOf } from '#/lib/text/text'
import bookBulkEditText from '#/text/book-bulk-edit.gen'

const say = textOf(bookBulkEditText)
/**
 * Shown at the bottom of the screen while any book is chosen: how many, and
 * the way to change them. Choosing and unchoosing happen on the books.
 */
export function BookBulkEditBar({
  count,
  onEdit,
}: {
  count: number
  onEdit: () => void
}) {
  return (
    <div
      aria-label={say('bulk-edit-bar.aria-label')}
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgb(0_0_0/0.08)] backdrop-blur lg:left-[240px]"
      data-testid="bulk-bar"
      role="region"
    >
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-3">
        <p
          className="text-sm font-medium tabular-nums"
          data-testid="selected-count"
        >
          {say('bulk-edit-bar.p', { count })}
        </p>
        <Button aria-haspopup="dialog" onClick={onEdit}>
          <PencilLine /> {say('bulk-edit-bar.button')}
        </Button>
      </div>
    </div>
  )
}
