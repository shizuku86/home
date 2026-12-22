import { useEffect, useRef, useState } from 'react'

/** How long after opening nothing is taken (a double click's second). */
const ARM_MS = 400

/**
 * How the new UI's small menus behave, mounted each time one opens: closed
 * by Escape, Tab or a press outside `root` (and by choosing), none of them
 * taken in the first moment after opening. Arrow keys, Home and End move
 * between the items; the one at `start` has the focus first.
 */
export function useArmedMenu({
  count,
  start = 0,
  root,
  onClose,
}: {
  count: number
  start?: number
  root: React.RefObject<HTMLElement | null>
  /** `refocus`: from the keyboard, so the opener takes the focus back. */
  onClose: (refocus: boolean) => void
}) {
  const armed = useRef(false)
  const items = useRef<(HTMLButtonElement | null)[]>([])
  const [focused, setFocused] = useState(start)
  useEffect(() => {
    items.current[start]?.focus()
    const timer = setTimeout(() => {
      armed.current = true
    }, ARM_MS)
    const outside = (event: PointerEvent) => {
      if (armed.current && !root.current?.contains(event.target as Node))
        onClose(false)
    }
    document.addEventListener('pointerdown', outside)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('pointerdown', outside)
    }
    // Once per opening: the menu is mounted each time it opens.
  }, [])

  const move = (index: number) => {
    const next = (index + count) % count
    setFocused(next)
    items.current[next]?.focus()
  }
  const onKeyDown = (event: React.KeyboardEvent) => {
    const keys: Partial<Record<string, () => void>> = {
      ArrowDown: () => move(focused + 1),
      ArrowUp: () => move(focused - 1),
      Home: () => move(0),
      End: () => move(count - 1),
      Escape: () => armed.current && onClose(true),
      Tab: () => armed.current && onClose(true),
    }
    const act = keys[event.key]
    if (!act) return
    event.preventDefault()
    act()
  }

  return {
    /** For the menu itself. */
    onKeyDown,
    /** For the item at `index`; `choose` is not taken at once. */
    item: (index: number, choose: () => void) => ({
      ref: (element: HTMLButtonElement | null) => {
        items.current[index] = element
      },
      tabIndex: index === focused ? 0 : -1,
      onFocus: () => setFocused(index),
      onClick: () => {
        if (armed.current) choose()
      },
    }),
  }
}
