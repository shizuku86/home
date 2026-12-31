import { useEffect, useRef } from 'react'

import { noteCoverOpened } from '#/lib/cover/cover-count'
import { cn } from '#/lib/utils'

/**
 * A screen over the whole page that only its own buttons take away: the
 * iOS app's 制御 (app-control-cover.tsx) and the blue
 * screens of the evening, the night and the morning (routine-cover.tsx).
 */
export function CoverDialog({
  labelledBy,
  testId,
  className,
  style,
  children,
}: {
  labelledBy: string
  testId: string
  className?: string
  style?: React.CSSProperties
  children: React.ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)

  // Over everything (the top layer), with the page behind it out of reach.
  // A ringing alarm's window alone stands over it, whichever opened first
  // (stopping an alarm is not using the app; once stopped, the cover is
  // there again): told here, it opens again on top. The page's scrolling
  // is left alone: the cover fills the screen, and that window holds and
  // gives back the scrolling itself.
  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    dialog.showModal()
    noteCoverOpened()
    return () => {
      if (dialog.open) dialog.close()
    }
  }, [])

  return (
    <dialog
      ref={ref}
      aria-labelledby={labelledBy}
      data-testid={testId}
      style={style}
      className={cn(
        'new-ui m-0 h-dvh max-h-none w-screen max-w-none border-0 bg-n-bg p-0 text-n-ink backdrop:bg-n-bg',
        className,
      )}
      // Esc does not take it away: only its own buttons do.
      onCancel={(event) => event.preventDefault()}
      // Should a browser close it anyway, it opens again while it is to stay.
      onClose={() => {
        setTimeout(() => {
          const dialog = ref.current
          if (!dialog?.isConnected || dialog.open) return
          dialog.showModal()
          // On top again: a ringing alarm's window goes over it again.
          noteCoverOpened()
        })
      }}
    >
      {children}
    </dialog>
  )
}
