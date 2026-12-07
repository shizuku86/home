import { cn } from '#/lib/utils'
import type { Selection } from '#/components/book-list/selection'
import { useShared } from '#/components/book-list/shared-shelf'

/**
 * The check box in the corner of a cover or card. It is its own target:
 * the rest of the cover still opens the book. On screens with a mouse it
 * shows on hover until something is chosen; touch screens always show it.
 */
export function SelectBox({
  selection,
  ids,
  label,
}: {
  selection: Selection
  ids: string[]
  label: string
}) {
  const state = selection.state(ids)
  if (useShared()) return null
  return (
    <label
      className={cn(
        'absolute top-1.5 left-1.5 z-20 flex size-8 cursor-pointer items-center justify-center rounded-md bg-background/90 shadow-sm ring-1 ring-black/10 transition-opacity',
        !selection.any &&
          'opacity-0 group-hover/item:opacity-100 focus-within:opacity-100 [@media(hover:none)]:opacity-100',
      )}
    >
      <input
        aria-label={label}
        checked={state === 'all'}
        className="size-4 accent-primary"
        ref={(input) => {
          if (input) input.indeterminate = state === 'some'
        }}
        type="checkbox"
        onChange={() => selection.toggle(ids)}
      />
    </label>
  )
}
