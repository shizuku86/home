import { useEffect, useState } from 'react'
import { ShieldBan } from 'lucide-react'

import { authClient } from '#/lib/auth-client'
import type { Control } from '#/lib/control/control-api'
import { releaseControlOf, useControl } from '#/lib/control/control-store'
import { errorText } from '#/lib/error-text'
import type { Span } from '#/lib/span/span-types'
import { NewButton } from '../new-button'
import { ReadingCover } from '../reading/reading-cover'
import { useReadings } from '../reading/use-readings'
import { CoverDialog } from './cover-dialog'

import { textOf } from '#/lib/text/text'
import appCoverText from '#/text/app-cover.gen'

const say = textOf(appCoverText)

/**
 * In the iOS app (iPhone, iPad): while the devices are held (制御,
 * docs/device-control.md), the whole app is covered, as the Windows app
 * covers every screen. While reading, it is the reading's; else only 解除する works; 制御する is shown, already in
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

/** How often, and how many times, a hold just made looks for its reading. */
const lookEvery = 2000
const looks = 10

/**
 * The cover of one hold: while the reading it was made for goes on, that
 * and 読み終わった (docs/reading.md); 制御 itself for any other, and where
 * the records are closed.
 */
function Cover({ user, control }: { user: string; control: Control }) {
  const readings = useReadings()
  const { records, readAgain } = readings
  const found =
    records?.out?.hold === control.changedAt ? records.out : undefined
  // Ended, it stays until the hold is freed (or that failed).
  const [ending, setEnding] = useState<Span>()
  const [unfreed, setUnfreed] = useState(false)
  const reading = found ?? ending
  // The hold is made just before its reading is saved.
  const looking = !reading
  useEffect(() => {
    if (!looking) return
    let left = looks
    const timer = setInterval(() => {
      if (left-- > 0) readAgain()
      else clearInterval(timer)
    }, lookEvery)
    return () => clearInterval(timer)
  }, [looking, readAgain])
  return (
    <CoverDialog
      labelledBy="app-control-cover-heading"
      testId="app-control-cover"
    >
      {reading ? (
        <ReadingCover
          readings={readings}
          reading={reading}
          user={user}
          onEnd={async () => {
            setEnding(reading)
            // Freed, this is gone with its hold; if not, 解除する is there.
            setUnfreed(await readings.end(reading))
            setEnding(undefined)
          }}
        />
      ) : (
        <Held user={user} control={control} unfreed={unfreed} />
      )}
    </CoverDialog>
  )
}

function Held({
  user,
  control,
  unfreed,
}: {
  user: string
  control: Control
  /** The reading was ended, but its hold was not freed. */
  unfreed: boolean
}) {
  const [releasing, setReleasing] = useState(false)
  const [error, setError] = useState(unfreed ? say('control.failed') : '')

  return (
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
  )
}
