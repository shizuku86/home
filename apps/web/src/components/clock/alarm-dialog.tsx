import { useState } from 'react'

import { inputClassName } from '#/components/auth-card'
import { ChimeFields } from '#/components/clock/chime-fields'
import { Button } from '#/components/ui/button'
import { Dialog } from '#/components/ui/dialog'
import { nextDate } from '#/lib/clock/alarm'
import type { Alarm, ChimeSound } from '#/lib/clock/alarm'
import { prepareChime } from '#/lib/clock/chime'
import { FormAlert } from '#/components/form-alert'

import { textOf } from '#/lib/text/text'
import { weekdayNames } from '#/lib/text/weekday-names'
import clockText from '#/text/clock.gen'

const say = textOf(clockText)
const dayNames = weekdayNames

/** A new alarm, or one to change: what it is to become. */
export function AlarmDialog({
  alarm,
  saving,
  error,
  onSave,
  onClose,
}: {
  /** Undefined for a new one. */
  alarm: Alarm | undefined
  saving: boolean
  error?: string
  onSave: (alarm: Alarm) => void
  onClose: () => void
}) {
  const [time, setTime] = useState(alarm?.time ?? '07:00')
  const [days, setDays] = useState(alarm?.days ?? [])
  const [name, setName] = useState(alarm?.name ?? '')
  const [sound, setSound] = useState<ChimeSound>(alarm?.sound ?? 'bell')
  const [snoozeMinutes, setSnooze] = useState(alarm?.snoozeMinutes ?? 5)
  return (
    <Dialog
      footer={
        <Button
          disabled={saving || !/^\d\d:\d\d$/.test(time)}
          form="alarm-form"
          type="submit"
        >
          {saving ? say('alarm-dialog.button') : say('alarm-dialog.button-2')}
        </Button>
      }
      open
      title={alarm ? say('alarm-dialog.title') : say('alarm-dialog.title-2')}
      onClose={() => {
        if (!saving) onClose()
      }}
    >
      <form
        className="grid gap-4"
        id="alarm-form"
        onSubmit={(event) => {
          event.preventDefault()
          // Saving is a press, which lets the page sound at the time.
          prepareChime()
          const now = new Date()
          onSave({
            id: alarm?.id ?? crypto.randomUUID(),
            time,
            days: [...days].sort(),
            date: days.length ? null : nextDate(time, now),
            name: name.trim(),
            sound,
            snoozeMinutes,
            on: true,
            since: now.getTime(),
          })
        }}
      >
        <label className="grid gap-1 text-sm">
          {say('alarm-dialog.label')}
          <input
            className={`${inputClassName} w-36 text-lg`}
            required
            type="time"
            value={time}
            onChange={(event) => setTime(event.target.value)}
          />
        </label>
        <fieldset className="grid gap-2">
          <legend className="text-sm">{say('alarm-dialog.legend')}</legend>
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            {dayNames().map((label, day) => (
              <label
                className="inline-flex items-center gap-1.5 text-sm"
                key={day}
              >
                <input
                  checked={days.includes(day)}
                  className="size-4"
                  type="checkbox"
                  onChange={(event) =>
                    setDays(
                      event.target.checked
                        ? [...days, day]
                        : days.filter((d) => d !== day),
                    )
                  }
                />
                {label}
              </label>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            {say('alarm-dialog.p')}
          </p>
        </fieldset>
        <label className="grid gap-1 text-sm">
          {say('alarm-dialog.label-2')}
          <input
            className={inputClassName}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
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
