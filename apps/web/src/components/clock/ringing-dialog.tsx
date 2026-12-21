import { useState } from 'react'

import { Button } from '#/components/ui/button'
import { Dialog } from '#/components/ui/dialog'
import { useCanChime } from '#/lib/clock/chime'
import type { Ringing } from '#/lib/clock/clock-store'
import { extend, snooze, stopRinging } from '#/lib/clock/ring-actions'
import { useClockData } from '#/lib/clock/use-clock-data'
import { FormAlert } from '#/components/form-alert'

import { textOf } from '#/lib/text/text'
import clockText from '#/text/clock.gen'

const say = textOf(clockText)
const clockTime = new Intl.DateTimeFormat('ja-JP', {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

/**
 * What is sounding, on whatever page is open. Only its own buttons end it:
 * no 閉じる, Esc or click outside, so it never goes quiet unseen.
 */
export function RingingDialog({ ring }: { ring: Ringing | undefined }) {
  const { change } = useClockData()
  const sounds = useCanChime()
  const [failed, setFailed] = useState(false)
  const [saving, setSaving] = useState(false)
  const run = (action: () => Promise<void>) => {
    setFailed(false)
    setSaving(true)
    action()
      .catch(() => setFailed(true))
      .finally(() => setSaving(false))
  }
  const alarm = ring?.kind === 'alarm'
  return (
    <Dialog
      // A new window for each, so a double press on one does not end the
      // next.
      key={ring?.key}
      closable={false}
      description={
        ring && alarm ? clockTime.format(new Date(ring.due)) : undefined
      }
      footer={
        ring && (
          <>
            {alarm ? (
              <Button
                disabled={saving}
                variant="outline"
                onClick={() => snooze(ring, Date.now())}
              >
                {say('ringing-dialog.button', {
                  snoozeMinutes: ring.snoozeMinutes,
                })}
              </Button>
            ) : (
              <Button
                variant="outline"
                disabled={saving}
                onClick={() => run(() => extend(ring, change, Date.now()))}
              >
                {say('ringing-dialog.button-2')}
              </Button>
            )}
            <Button
              disabled={saving}
              onClick={() => run(() => stopRinging(ring, change))}
            >
              {say('ringing-dialog.button-3')}
            </Button>
          </>
        )
      }
      open={!!ring}
      title={
        alarm ? say('ringing-dialog.title') : say('ringing-dialog.title-2')
      }
      onClose={() => undefined}
    >
      <p className="text-lg font-medium">
        {ring?.name ||
          (alarm ? say('ringing-dialog.p') : say('ringing-dialog.p-2'))}
      </p>
      {!sounds && (
        <p className="mt-2 text-xs text-muted-foreground">
          {say('ringing-dialog.p-3')}
        </p>
      )}
      <FormAlert
        className="mt-2"
        message={failed ? say('ringing-dialog.message') : undefined}
      />
    </Dialog>
  )
}
