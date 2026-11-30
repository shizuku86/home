import { useId } from 'react'

import { cn } from '#/lib/utils'

export interface Segment<T extends string> {
  value: T
  label: string
  icon?: React.ReactNode
}

/**
 * One of a few choices, shown side by side in one frame under a visible
 * name, with the current one filled in. Each choice is a native radio
 * button: pressing it again changes nothing, going back means pressing the
 * other choice, which is always in sight, and the arrow keys move between
 * them as in any radio group.
 */
export function SegmentedControl<T extends string>({
  label,
  value,
  options,
  onChange,
  disabled,
  labelHidden,
  className,
}: {
  label: string
  value: T
  options: readonly Segment<T>[]
  onChange: (value: T) => void
  disabled?: boolean
  /** Keeps the name for screen readers when the field above shows one. */
  labelHidden?: boolean
  className?: string
}) {
  const id = useId()
  return (
    <div className={cn('flex min-w-0 items-center gap-2', className)}>
      <span
        className={cn(
          'shrink-0 text-xs font-medium text-muted-foreground',
          labelHidden && 'sr-only',
        )}
        id={`${id}-label`}
      >
        {label}
      </span>
      <div
        aria-labelledby={`${id}-label`}
        className="inline-flex min-w-0 justify-self-start rounded-lg border bg-muted/40 p-0.5"
        role="radiogroup"
      >
        {options.map((option) => {
          const checked = option.value === value
          return (
            <label
              className={cn(
                'relative inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md px-3 text-xs font-medium whitespace-nowrap transition-colors has-[:disabled]:cursor-default has-[:disabled]:opacity-50 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring [&_svg]:size-3.5',
                checked
                  ? 'bg-background text-foreground shadow-sm ring-1 ring-black/10'
                  : 'text-muted-foreground hover:text-foreground',
              )}
              key={option.value}
            >
              <input
                checked={checked}
                className="absolute inset-0 cursor-[inherit] appearance-none rounded-md opacity-0"
                disabled={disabled}
                name={id}
                type="radio"
                value={option.value}
                onChange={() => onChange(option.value)}
              />
              {option.icon}
              {option.label}
            </label>
          )
        })}
      </div>
    </div>
  )
}
