import { Dices } from 'lucide-react'

import { Button } from '#/components/ui/button'
import type { Selection } from './selection'

/** Choosing every shown book, clearing the choice, and 読む本を選ぶ. */
export function SelectionTools({
  shownIds,
  selection,
  onClear,
  onPick,
}: {
  shownIds: string[]
  selection: Selection
  onClear: () => void
  onPick: () => void
}) {
  const shownState = selection.state(shownIds)
  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <label className="inline-flex min-h-9 items-center gap-2 text-sm">
          <input
            checked={shownState === 'all'}
            className="size-4 accent-primary"
            disabled={shownIds.length === 0}
            ref={(input) => {
              if (input) input.indeterminate = shownState === 'some'
            }}
            type="checkbox"
            onChange={() => selection.toggle(shownIds)}
          />
          表示中の{shownIds.length}冊をすべて選択
        </label>
        <Button
          disabled={!selection.any}
          size="sm"
          variant="ghost"
          onClick={onClear}
        >
          選択を解除
        </Button>
      </div>
      <Button
        aria-haspopup="dialog"
        size="sm"
        variant="outline"
        onClick={onPick}
      >
        <Dices /> 読む本を選ぶ
      </Button>
    </div>
  )
}
