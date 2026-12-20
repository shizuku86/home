import { ArrowDown, ArrowUp, X } from 'lucide-react'

import { Button } from '#/components/ui/button'

/** Moves a row of a list being edited up or down, or takes it out. */
export function RowControls({
  index,
  count,
  busy,
  removeLabel,
  onMove,
  onRemove,
}: {
  index: number
  count: number
  busy: boolean
  /** What 外す says to assistive technology, as `この手順を外す`. */
  removeLabel: string
  onMove: (by: -1 | 1) => void
  onRemove: () => void
}) {
  return (
    <div className="flex gap-1">
      <Button
        aria-label="上へ"
        disabled={busy || index === 0}
        size="icon"
        type="button"
        variant="outline"
        onClick={() => onMove(-1)}
      >
        <ArrowUp aria-hidden="true" />
      </Button>
      <Button
        aria-label="下へ"
        disabled={busy || index === count - 1}
        size="icon"
        type="button"
        variant="outline"
        onClick={() => onMove(1)}
      >
        <ArrowDown aria-hidden="true" />
      </Button>
      <Button
        aria-label={removeLabel}
        disabled={busy}
        size="icon"
        type="button"
        variant="outline"
        onClick={onRemove}
      >
        <X aria-hidden="true" />
      </Button>
    </div>
  )
}
