import { useState } from 'react'

import { useCanChime } from '#/lib/clock/chime'
import type { Ringing } from '#/lib/clock/clock-store'
import { extend, snooze, stopRinging } from '#/lib/clock/ring-actions'
import { useClockData } from '#/lib/clock/use-clock-data'
import { currentLanguage } from '#/lib/text/language'
import { textScale } from '../accessibility/text-size'
import { useTextSize } from '../accessibility/use-text-size'
import { NewButton } from '../new-button'
import { NewDialog } from '../new-dialog'

import { textOf } from '#/lib/text/text'
import clockText from '#/text/clock.gen'

const say = textOf(clockText)

/**
 * What is sounding, on whatever page of the new UI is open. Only its own
 * buttons end it, so it never goes quiet unseen (docs/clock-design.md 3.3).
 */
export function NewRingingDialog({ ring }: { ring: Ringing | undefined }) {
  const size = useTextSize()
  return (
    // It stands outside the frame, which sets the size of the text.
    <div style={{ '--n-text-scale': textScale(size) } as React.CSSProperties}>
      {/* A new window for each, so a double press on one does not end the next. */}
      {ring && <RingingWindow key={ring.key} ring={ring} />}
    </div>
  )
}

/** A key held down since the window before presses nothing here. */
const ignoreHeld = (event: React.KeyboardEvent) => {
  if (event.repeat) event.preventDefault()
}

function RingingWindow({ ring }: { ring: Ringing }) {
  const { change } = useClockData()
  const sounds = useCanChime()
  const [failed, setFailed] = useState(false)
  const [saving, setSaving] = useState(false)
  const [openedAt] = useState(() => Date.now())
  // The window ignores the pointer for a moment after opening; Enter too,
  // so a double press on the one before does not answer this one unseen.
  const answer = (action: () => void) => () => {
    if (Date.now() - openedAt >= 400) action()
  }
  const run = (action: () => Promise<void>) => {
    setFailed(false)
    setSaving(true)
    action()
      .catch(() => setFailed(true))
      .finally(() => setSaving(false))
  }
  const alarm = ring.kind === 'alarm'
  return (
    <NewDialog
      closable={false}
      title={
        alarm ? say('ringing-dialog.title') : say('ringing-dialog.title-2')
      }
      description={
        alarm
          ? new Intl.DateTimeFormat(currentLanguage(), {
              hour: '2-digit',
              minute: '2-digit',
              hourCycle: 'h23',
            }).format(ring.due)
          : undefined
      }
      onClose={() => undefined}
      footer={
        <>
          <NewButton
            look="secondary"
            disabled={saving}
            onKeyDown={ignoreHeld}
            onClick={answer(() =>
              alarm
                ? snooze(ring, Date.now())
                : run(() => extend(ring, change, Date.now())),
            )}
          >
            {alarm
              ? say('ringing-dialog.button', {
                  snoozeMinutes: ring.snoozeMinutes,
                })
              : say('ringing-dialog.button-2')}
          </NewButton>
          <NewButton
            disabled={saving}
            onKeyDown={ignoreHeld}
            onClick={answer(() => run(() => stopRinging(ring, change)))}
          >
            {say('ringing-dialog.button-3')}
          </NewButton>
        </>
      }
    >
      <p className="text-n-lg font-bold">
        {ring.name ||
          (alarm ? say('ringing-dialog.p') : say('ringing-dialog.p-2'))}
      </p>
      {!sounds && (
        <p className="mt-2 text-n-xs text-n-muted">
          {say('ringing-dialog.p-3')}
        </p>
      )}
      {failed && (
        <p role="alert" className="mt-2 text-n-sm text-n-danger">
          {say('ringing-dialog.message')}
        </p>
      )}
    </NewDialog>
  )
}
