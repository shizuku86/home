import { useEffect, useRef, useState } from 'react'
import { ShieldBan } from 'lucide-react'

import { authClient } from '#/lib/auth-client'
import { noteCoverOpened } from '#/lib/cover/cover-count'
import type { Control } from '#/lib/control/control-api'
import { releaseControlOf, useControl } from '#/lib/control/control-store'
import { errorText } from '#/lib/error-text'
import { NewButton } from '../new-button'

import { textOf } from '#/lib/text/text'
import appCoverText from '#/text/app-cover.gen'

const say = textOf(appCoverText)

/**
 * In the iOS app (iPhone, iPad): while the devices are held (制御,
 * docs/device-control.md), the whole app is covered, as the Windows app
 * covers every screen. Only 解除する works; 制御する is shown, already in
 * force, and cannot be pressed. Screen Time covers the other apps; this
 * covers the app itself. The hold is read every few seconds by
 * `ControlToApp`, so a press on another device shows here too.
 */
export function AppControlCover() {
  const session = authClient.useSession()
  const user = session.data?.user.id
  const control = useControl(user)
  if (!user || !control?.controlled) return null
  // A new 制御する starts afresh (nothing of the last one's press).
  return <Cover key={control.changedAt} user={user} control={control} />
}

function Cover({ user, control }: { user: string; control: Control }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [releasing, setReleasing] = useState(false)
  const [error, setError] = useState('')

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
      aria-labelledby="app-control-cover-heading"
      data-testid="app-control-cover"
      className="new-ui m-0 h-dvh max-h-none w-screen max-w-none border-0 bg-n-bg p-0 text-n-ink backdrop:bg-n-bg"
      // Esc does not take it away: only 解除する does.
      onCancel={(event) => event.preventDefault()}
      // Should a browser close it anyway, it opens again while held.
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
      <div className="flex h-full flex-col items-center justify-center px-6 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] text-center">
        <ShieldBan aria-hidden="true" className="size-12 text-n-muted" />
        <h1
          id="app-control-cover-heading"
          className="mt-5 text-n-2xl font-extrabold"
        >
          {say('control.heading')}
        </h1>
        <p className="mt-2 text-n-muted">{say('control.note')}</p>
        <div className="mt-8 flex w-full max-w-[360px] flex-col gap-3">
          <NewButton disabled className="h-12 w-full">
            {say('control.on')}
          </NewButton>
          <NewButton
            look="secondary"
            disabled={releasing}
            className="h-12 w-full"
            onClick={() => {
              setReleasing(true)
              setError('')
              // Frees only the hold this covers for: a newer 制御する
              // pressed meanwhile stays.
              releaseControlOf(user, control.changedAt).catch(
                (cause: unknown) => {
                  setError(errorText(cause, say('control.failed')))
                  setReleasing(false)
                },
              )
            }}
          >
            {releasing ? say('control.releasing') : say('control.release')}
          </NewButton>
        </div>
        {error && (
          <p role="alert" className="mt-4 text-n-sm text-n-danger">
            {error}
          </p>
        )}
      </div>
    </dialog>
  )
}
