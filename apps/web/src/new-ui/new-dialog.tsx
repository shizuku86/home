import { useEffect, useId, useRef, useState } from 'react'
import { X } from 'lucide-react'

import { cn } from '#/lib/utils'

import { textOf } from '#/lib/text/text'
import newDialogText from '#/text/new-dialog.gen'

const say = textOf(newDialogText)

/**
 * The new UI's modal window, as the current `Dialog` behaves: the page
 * behind it can be neither pressed nor scrolled, only its body scrolls,
 * and it closes from 閉じる at the top right, Esc or a click outside, each
 * only while `closable`. For a moment after opening it ignores the
 * pointer, inside and out, so the second press of a double press on its
 * opener does nothing here. Its look is Twitter's: white, a thin line, no
 * shadow; a sheet from the bottom on phones.
 */
export function NewDialog({
  title,
  description,
  onClose,
  footer,
  closable = true,
  children,
}: {
  title: string
  description?: React.ReactNode
  onClose: () => void
  footer?: React.ReactNode
  closable?: boolean
  children?: React.ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const descriptionId = useId()
  const [armed, setArmed] = useState(false)
  const closableRef = useRef(closable)
  closableRef.current = closable

  // The page stays put behind the window.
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
      aria-describedby={description ? descriptionId : undefined}
      aria-labelledby={titleId}
      ref={ref}
      className="new-ui mx-auto mt-auto mb-0 flex max-h-[92dvh] w-full max-w-none flex-col overflow-hidden rounded-t-2xl border border-n-line bg-n-bg p-0 text-n-ink backdrop:bg-black/40 sm:my-auto sm:max-w-[600px] sm:rounded-2xl"
      // A click outside the window lands on the dialog element itself.
      onClick={(event) => {
        if (closable && armed && event.target === event.currentTarget) onClose()
      }}
      // Esc asks like 閉じる does; a window opened inside this one sends
      // its events up through React too: only this window's own count.
      onCancel={(event) => {
        if (event.target !== event.currentTarget) return
        event.preventDefault()
        if (closable) onClose()
      }}
      // Browsers may still close on a repeated Esc: open it again while it
      // is to stay (the parent unmounts it to close it).
      onClose={(event) => {
        if (event.target !== event.currentTarget) return
        if (closableRef.current) onClose()
        setTimeout(() => {
          const dialog = ref.current
          if (dialog?.isConnected && !dialog.open) dialog.showModal()
        })
      }}
    >
      <div
        className={cn(
          'flex min-h-0 flex-1 flex-col',
          !armed && 'pointer-events-none',
        )}
      >
        <header className="flex items-center justify-between gap-3 border-b border-n-line px-4 py-2">
          <div className="min-w-0 py-1">
            <h2 className="text-n-lg font-bold" id={titleId}>
              {title}
            </h2>
            {description && (
              <p className="text-n-xs text-n-muted" id={descriptionId}>
                {description}
              </p>
            )}
          </div>
          {closable && (
            <button
              type="button"
              onClick={onClose}
              className="-mr-2 inline-flex h-9 shrink-0 items-center gap-1 rounded-full px-3 text-n-sm font-bold hover:bg-n-surface focus-visible:outline-2 focus-visible:outline-n-accent"
            >
              <X aria-hidden="true" className="size-4" />
              {say('close')}
            </button>
          )}
        </header>
        <div className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3">
          {children}
        </div>
        {footer && (
          <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-n-line px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            {footer}
          </footer>
        )}
      </div>
    </dialog>
  )
}
