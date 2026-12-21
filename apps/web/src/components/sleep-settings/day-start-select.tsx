import { inputClassName } from '#/components/auth-card'

import { textOf } from '#/lib/text/text'
import sleepSettingsText from '#/text/sleep-settings.gen'

const say = textOf(sleepSettingsText)
/** The hour a day starts at, for counting a night to the day before. */
export function DayStartSelect({
  value,
  disabled,
  onChange,
}: {
  value: number
  disabled: boolean
  onChange: (hour: number) => void
}) {
  return (
    <label className="grid gap-1 text-sm font-medium">
      {say('day-start-select.label')}
      <select
        className={inputClassName}
        disabled={disabled}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      >
        {Array.from({ length: 24 }, (_, hour) => (
          <option key={hour} value={hour}>
            {say('day-start-select.option', { hour })}
          </option>
        ))}
      </select>
      <span className="text-xs font-normal text-muted-foreground">
        {say('day-start-select.span')}
      </span>
    </label>
  )
}
