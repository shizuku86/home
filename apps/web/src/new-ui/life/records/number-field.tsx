import { cn } from '#/lib/utils'
import { newFieldLook } from '../../new-field-look'

/** A field under its label. */
export const labelLook = 'grid min-w-0 gap-1 text-n-xs font-bold text-n-muted'

/** A number typed under its label. */
export function NumberField({
  label,
  value,
  wrong,
  whole,
  className,
  onChange,
}: {
  label: string
  value: string
  wrong: boolean
  /** Whether only whole numbers are taken (the price). */
  whole?: boolean
  className: string
  onChange: (value: string) => void
}) {
  return (
    <label className={labelLook}>
      {label}
      <input
        inputMode={whole ? 'numeric' : 'decimal'}
        aria-invalid={wrong || undefined}
        className={cn(newFieldLook, className)}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  )
}
