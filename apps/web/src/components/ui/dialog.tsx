import { useEffect, useId, useRef, useState } from 'react'
import { X } from 'lucide-react'

import { Button } from '#/components/ui/button'
import { cn } from '#/lib/utils'

import { textOf } from '#/lib/text/text'
import uiText from '#/text/ui.gen'

const say = textOf(uiText)
/**
 * A modal window. The page behind it can be neither pressed nor scrolled,
 * and only the window's own body scrolls, so 閉じる at the top right stays
 * in sight. It closes from 閉じる, Esc, or a click outside it, each time
 * only when the parent agrees. For a moment after opening it ignores the
 * pointer, outside as well as inside, so the second press of a double
 * press on its opener neither closes it nor presses something in it.
 * Not `closable` (a ringing timer), it has no 閉じる and Esc and a click
 * outside do nothing: only its own buttons end it.
 */
export function Dialog({
  open,
  title,
  description,
  onClose,
  footer,
  className,
  closable = true,
  children,
}: {
  open: boolean
  title: string
  description?: React.ReactNode
  onClose: () => void
  footer?: React.ReactNode
  className?: string
  closable?: boolean
  children?: React.ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const descriptionId = useId()
  const [armed, setArmed] = useState(false)
  const openRef = useRef(open)
  openRef.current = open

  // The page stays put behind the window.
  useEffect(() => {
    if (!open) return
    const root = document.documentElement
    const previous = root.style.overflow
    root.style.overflow = 'hidden'
    return () => {
      root.style.overflow = previous
    }
  }, [open])

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) {
      dialog.showModal()
      setArmed(false)
      const timer = setTimeout(() => setArmed(true), 400)
      return () => clearTimeout(timer)
    }
    if (!open && dialog.open) dialog.close()
  }, [open])

  return (
    <dialog
      aria-describedby={description ? descriptionId : undefined}
      aria-labelledby={titleId}
      className={cn(
        // A sheet from the bottom on phones, a centred window on wider screens.
        // Only the body scrolls: the window itself never does.
        'mx-auto mt-auto mb-0 hidden max-h-[92dvh] w-full max-w-none flex-col overflow-hidden rounded-t-2xl border bg-background p-0 text-foreground shadow-xl backdrop:bg-black/50 sm:my-auto sm:max-w-lg sm:rounded-2xl open:flex',
        className,
      )}
      ref={ref}
      // A click outside the window lands on the dialog element itself.
      onClick={(event) => {
        if (closable && armed && event.target === event.currentTarget) onClose()
      }}
      // Esc asks the parent like 閉じる does, which may keep the window
      // open (while deleting, for one); it only closes once `open` is false.
      // A window opened inside this one (a confirmation) sends its events
      // up through React too: only this window's own are heard.
      onCancel={(event) => {
        if (event.target !== event.currentTarget) return
        event.preventDefault()
        if (closable) onClose()
      }}
      // Browsers may still close on a repeated Esc. Ask the parent, and
      // show the window again if it is to stay open.
      onClose={(event) => {
        if (event.target !== event.currentTarget || !openRef.current) return
        onClose()
        setTimeout(() => {
          const dialog = ref.current
          if (openRef.current && dialog && !dialog.open) dialog.showModal()
        })
      }}
    >
      {open && (
        <div
          className={cn(
            'flex min-h-0 flex-1 flex-col',
            !armed && 'pointer-events-none',
          )}
        >
          <header className="flex items-start justify-between gap-3 border-b px-5 py-3">
            <div className="min-w-0 pt-1">
              <h2 className="text-base font-semibold" id={titleId}>
                {title}
              </h2>
              {description && (
                <p
                  className="mt-1 text-xs text-muted-foreground"
                  id={descriptionId}
                >
                  {description}
                </p>
              )}
            </div>
            {closable && (
              <Button
                className="shrink-0"
                size="sm"
                type="button"
                variant="ghost"
                onClick={onClose}
              >
                <X /> {say('dialog.button')}
              </Button>
            )}
          </header>
          <div className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">
            {children}
          </div>
          {footer && (
            <footer className="flex flex-wrap items-center justify-end gap-2 border-t px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              {footer}
            </footer>
          )}
        </div>
      )}
    </dialog>
  )
}
