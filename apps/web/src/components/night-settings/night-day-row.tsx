import { inputClassName } from '#/components/auth-card'
import type { NightDayDraft } from '#/lib/night-settings/night-draft'

/** One day of the week: whether it has a night, and its times. */
export function NightDayRow({
  name,
  day,
  disabled,
  onChange,
}: {
  name: string
  day: NightDayDraft
  disabled: boolean
  onChange: (day: NightDayDraft) => void
}) {
  const timesDisabled = disabled || !day.on
  return (
    <div className="grid grid-cols-[5rem_1fr_1fr] items-center gap-3 text-sm">
      <label className="flex items-center gap-2 font-medium">
        <input
          checked={day.on}
          className="size-4"
          disabled={disabled}
          type="checkbox"
          onChange={(event) => onChange({ ...day, on: event.target.checked })}
        />
        {name}曜日
      </label>
      <label className="grid gap-1 text-xs text-muted-foreground">
        寝る時刻
        <input
          className={inputClassName}
          disabled={timesDisabled}
          type="time"
          value={day.bed}
          onChange={(event) => onChange({ ...day, bed: event.target.value })}
        />
      </label>
      <label className="grid gap-1 text-xs text-muted-foreground">
        起きる時刻
        <input
          className={inputClassName}
          disabled={timesDisabled}
          type="time"
          value={day.wake}
          onChange={(event) => onChange({ ...day, wake: event.target.value })}
        />
      </label>
    </div>
  )
}
