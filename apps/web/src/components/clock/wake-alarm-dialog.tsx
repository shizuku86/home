import { useState } from 'react'

import { inputClassName } from '#/components/auth-card'
import { ChimeFields } from '#/components/clock/chime-fields'
import { Button } from '#/components/ui/button'
import { Dialog } from '#/components/ui/dialog'
import type { ChimeSound } from '#/lib/clock/alarm'
import { minutesBeforeChoices } from '#/lib/clock/wake-alarm'
import type { WakeAlarm } from '#/lib/clock/wake-alarm'
import { FormAlert } from '#/components/form-alert'

import { textOf } from '#/lib/text/text'
import clockText from '#/text/clock.gen'

const say = textOf(clockText)
/** Changes the wake alarm: when before the wake time, its sound, its snooze. */
export function WakeAlarmDialog({
  alarm,
  saving,
  error,
  onSave,
  onClose,
}: {
  alarm: WakeAlarm
  saving: boolean
  error?: string
  onSave: (alarm: WakeAlarm) => void
  onClose: () => void
}) {
  const [minutesBefore, setMinutesBefore] = useState(alarm.minutesBefore)
  const [sound, setSound] = useState<ChimeSound>(alarm.sound)
  const [snoozeMinutes, setSnooze] = useState(alarm.snoozeMinutes)
  const choices = minutesBeforeChoices.some((m) => m === alarm.minutesBefore)
    ? minutesBeforeChoices
    : [...minutesBeforeChoices, alarm.minutesBefore].sort((a, b) => a - b)
  return (
    <Dialog
      footer={
        <Button disabled={saving} form="wake-alarm-form" type="submit">
          {saving ? say('alarm-dialog.button') : say('alarm-dialog.button-2')}
        </Button>
      }
      open
      title={say('wake-alarm-dialog.title')}
      onClose={() => {
        if (!saving) onClose()
      }}
    >
      <form
        className="grid gap-4"
        id="wake-alarm-form"
        onSubmit={(event) => {
          event.preventDefault()
          onSave({
            on: true,
            minutesBefore,
            sound,
            snoozeMinutes,
            since: Date.now(),
          })
        }}
      >
        <label className="grid gap-1 text-sm">
          {say('wake-alarm-dialog.label')}
          <select
            className={`${inputClassName} w-48`}
            value={minutesBefore}
            onChange={(event) => setMinutesBefore(Number(event.target.value))}
          >
            {choices.map((minutes) => (
              <option key={minutes} value={minutes}>
                {minutes === 0
                  ? say('wake-alarm-dialog.option')
                  : say('wake-alarm-dialog.option-2', { minutes })}
              </option>
            ))}
          </select>
        </label>
        <p className="text-xs text-muted-foreground">
          {say('wake-alarm-dialog.p')}
        </p>
        <ChimeFields
          snoozeMinutes={snoozeMinutes}
          sound={sound}
          onSnooze={setSnooze}
          onSound={setSound}
        />
        <FormAlert message={error} />
      </form>
    </Dialog>
  )
}
