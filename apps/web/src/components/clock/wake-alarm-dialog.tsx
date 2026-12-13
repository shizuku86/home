import { useState } from 'react'

import { inputClassName } from '#/components/auth-card'
import { ChimeFields } from '#/components/clock/chime-fields'
import { Button } from '#/components/ui/button'
import { Dialog } from '#/components/ui/dialog'
import type { ChimeSound } from '#/lib/clock/alarm'
import { minutesBeforeChoices } from '#/lib/clock/wake-alarm'
import type { WakeAlarm } from '#/lib/clock/wake-alarm'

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
          {saving ? '保存中…' : '保存'}
        </Button>
      }
      open
      title="起床アラームを変える"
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
          鳴らす時刻
          <select
            className={`${inputClassName} w-48`}
            value={minutesBefore}
            onChange={(event) => setMinutesBefore(Number(event.target.value))}
          >
            {choices.map((minutes) => (
              <option key={minutes} value={minutes}>
                {minutes === 0
                  ? '起床時刻ちょうど'
                  : `起床時刻の${minutes}分前`}
              </option>
            ))}
          </select>
        </label>
        <p className="text-xs text-muted-foreground">
          起床時刻は、睡眠の設定の「PCの夜の制限」で曜日ごとに決めた時刻です。おやすみの後、まだおはようを押していないときだけ鳴ります。止めてもおはようにはなりません。
        </p>
        <ChimeFields
          snoozeMinutes={snoozeMinutes}
          sound={sound}
          onSnooze={setSnooze}
          onSound={setSound}
        />
        {error && (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        )}
      </form>
    </Dialog>
  )
}
