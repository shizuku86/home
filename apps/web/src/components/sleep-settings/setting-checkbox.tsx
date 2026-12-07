import type { ReactNode } from 'react'

/** One on/off setting: its name, and what it does underneath. */
export function SettingCheckbox({
  checked,
  disabled,
  title,
  description,
  role,
  onChange,
}: {
  checked: boolean
  disabled: boolean
  title: ReactNode
  description: ReactNode
  /** `switch` when it takes effect at once for others too. */
  role?: 'switch'
  onChange: (checked: boolean) => void
}) {
  return (
    <label className="flex items-start gap-3 text-sm">
      <input
        checked={checked}
        className="mt-0.5 size-4"
        disabled={disabled}
        role={role}
        type="checkbox"
        onChange={(event) => onChange(event.target.checked)}
      />
      <span>
        <span className="font-medium">{title}</span>
        <span className="mt-1 block text-xs text-muted-foreground">
          {description}
        </span>
      </span>
    </label>
  )
}
