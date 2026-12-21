import { inputClassName } from '#/components/auth-card'

import { textOf } from '#/lib/text/text'
import nightSettingsText from '#/text/night-settings.gen'

const say = textOf(nightSettingsText)
/** A number of minutes, with what it is for underneath. */
export function MinutesField({
  label,
  description,
  value,
  min,
  max,
  disabled,
  onChange,
}: {
  label: string
  description: string
  value: string
  min: number
  max: number
  disabled: boolean
  onChange: (value: string) => void
}) {
  return (
    <label className="grid gap-1 text-sm font-medium">
      {say('minutes-field.label', { label })}
      <input
        className={inputClassName}
        disabled={disabled}
        inputMode="numeric"
        max={max}
        min={min}
        type="number"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      <span className="text-xs font-normal text-muted-foreground">
        {description}
      </span>
    </label>
  )
}
