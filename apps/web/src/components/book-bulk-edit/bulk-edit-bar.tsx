import { PencilLine } from 'lucide-react'

import { Button } from '#/components/ui/button'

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
      aria-label="選択した本"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgb(0_0_0/0.08)] backdrop-blur lg:left-[240px]"
      data-testid="bulk-bar"
      role="region"
    >
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-3">
        <p
          className="text-sm font-medium tabular-nums"
          data-testid="selected-count"
        >
          {count}冊を選択中
        </p>
        <Button aria-haspopup="dialog" onClick={onEdit}>
          <PencilLine /> まとめて設定
        </Button>
      </div>
    </div>
  )
}
