import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'

import { cn } from '#/lib/utils'

import { textOf } from '#/lib/text/text'
import newHomeText from '#/text/new-home.gen'

const say = textOf(newHomeText)

/**
 * A column slid in over the page from its side, as Twitter's on a phone:
 * the menu from the left, the right column from the right. Like
 * `NewDialog`, the page behind can be neither pressed nor scrolled, and
 * it closes from 閉じる, Esc or a press outside (not in the moment after
 * opening, so a double press's second does nothing); swiped back towards
 * its side, it closes too.
 */
export function NewSheet({
  side,
  label,
  onClose,
  children,
}: {
  side: 'left' | 'right'
  /** Its name, as the reader hears it. */
  label: string
  onClose: () => void
  children: React.ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const [armed, setArmed] = useState(false)
  const touch = useRef<{ x: number; y: number }>(undefined)

  useEffect(() => {
    const root = document.documentElement
    const previous = root.style.overflow
    root.style.overflow = 'hidden'
    return () => {
      root.style.overflow = previous
    }
  }, [])

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    dialog.showModal()
    const timer = setTimeout(() => setArmed(true), 400)
    return () => {
      clearTimeout(timer)
      if (dialog.open) dialog.close()
    }
  }, [])

  return (
    <dialog
      ref={ref}
      aria-label={label}
      className={cn(
        'new-ui fixed inset-y-0 m-0 h-dvh max-h-none w-[min(85vw,340px)] max-w-none overflow-hidden border-n-line bg-n-bg p-0 text-n-ink backdrop:bg-black/40',
        side === 'left'
          ? 'n-sheet-left right-auto left-0 border-r'
          : // A strip of the page is left, to press outside.
            'n-sheet-right right-0 left-auto w-[min(88vw,420px)] border-l',
      )}
      onClick={(event) => {
        if (armed && event.target === event.currentTarget) onClose()
      }}
      onCancel={(event) => {
        if (event.target !== event.currentTarget) return
        event.preventDefault()
        onClose()
      }}
      onTouchStart={(event) => {
        const first = event.touches[0]
        touch.current = { x: first.clientX, y: first.clientY }
      }}
      onTouchEnd={(event) => {
        const start = touch.current
        touch.current = undefined
        const last = event.changedTouches[0]
        if (!start || !armed) return
        const dx = last.clientX - start.x
        const dy = last.clientY - start.y
        // Swiped back towards its own side, more across than down.
        const back = side === 'left' ? -dx : dx
        if (back > 60 && Math.abs(dy) < back / 2) onClose()
      }}
    >
      <div className="flex h-full flex-col">
        <div
          className={cn(
            'flex shrink-0 px-2 pt-2',
            side === 'left' ? 'justify-end' : 'justify-start',
          )}
        >
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 items-center gap-1 rounded-full px-3 text-n-sm font-bold hover:bg-n-surface focus-visible:outline-2 focus-visible:outline-n-accent"
          >
            <X aria-hidden="true" className="size-4" />
            {say('sheet.close', { name: label })}
          </button>
        </div>
        <div className="relative min-h-0 flex-1 overflow-y-auto px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {children}
        </div>
      </div>
    </dialog>
  )
}
