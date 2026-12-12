import { useState } from 'react'

import { inputClassName } from '#/components/auth-card'
import { Button } from '#/components/ui/button'
import { Dialog } from '#/components/ui/dialog'
import { chimeSoundLabels, chimeSounds, nextDate } from '#/lib/clock/alarm'
import type { Alarm, ChimeSound } from '#/lib/clock/alarm'
import { prepareChime } from '#/lib/clock/chime'

const dayNames = ['日', '月', '火', '水', '木', '金', '土']
const snoozes = [1, 3, 5, 10, 15, 30]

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
          {saving ? '保存中…' : '保存'}
        </Button>
      }
      open
      title={alarm ? 'アラームを変える' : 'アラームを追加'}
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
          時刻
          <input
            className={`${inputClassName} w-36 text-lg`}
            required
            type="time"
            value={time}
            onChange={(event) => setTime(event.target.value)}
          />
        </label>
        <fieldset className="grid gap-2">
          <legend className="text-sm">繰り返す曜日</legend>
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            {dayNames.map((label, day) => (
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
            選ばなければ、次のその時刻に1回だけ鳴ります。
          </p>
        </fieldset>
        <label className="grid gap-1 text-sm">
          名前（任意）
          <input
            className={inputClassName}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <div className="flex flex-wrap gap-4">
          <label className="grid gap-1 text-sm">
            音
            <select
              className={inputClassName}
              value={sound}
              onChange={(event) => setSound(event.target.value as ChimeSound)}
            >
              {chimeSounds.map((option) => (
                <option key={option} value={option}>
                  {chimeSoundLabels[option]}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-sm">
            スヌーズ
            <select
              className={inputClassName}
              value={snoozeMinutes}
              onChange={(event) => setSnooze(Number(event.target.value))}
            >
              {snoozes.map((minutes) => (
                <option key={minutes} value={minutes}>
                  {minutes}分
                </option>
              ))}
            </select>
          </label>
        </div>
        {error && (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        )}
      </form>
    </Dialog>
  )
}
