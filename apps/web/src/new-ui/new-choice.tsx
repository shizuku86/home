import { useId } from 'react'

import { cn } from '#/lib/utils'

/**
 * One of a few, as radio buttons in one round frame, the chosen one
 * filled; its name (`legend`) says what they choose between, shown beside
 * them or, with `legendHidden`, only to screen readers. Pressing a choice
 * only chooses it: pressing it again changes nothing.
 */
export function NewChoice<T extends string>({
  legend,
  legendHidden = false,
  legendClassName,
  options,
  value,
  onChange,
  disabled,
  fill = false,
  className,
}: {
  legend: string
  legendHidden?: boolean
  /** Such as `hidden sm:inline`, to show the name only where there is room. */
  legendClassName?: string
  options: readonly { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
  disabled?: boolean
  /** Across the whole width, the choices sharing it (a narrow column). */
  fill?: boolean
  className?: string
}) {
  const name = useId()
  return (
    <div
      role="radiogroup"
      aria-label={legend}
      className={cn('flex min-w-0 items-center gap-2', className)}
    >
      {!legendHidden && (
        <span
          aria-hidden="true"
          className={cn(
            'shrink-0 text-n-xs font-bold text-n-muted',
            legendClassName,
          )}
        >
          {legend}
        </span>
      )}
      <div
        className={cn(
          'flex rounded-full border border-n-line p-0.5',
          fill && 'min-w-0 flex-1',
        )}
      >
        {options.map((option) => (
          <label
            key={option.value}
            className={cn(
              'relative flex h-8 cursor-pointer items-center justify-center rounded-full text-n-sm whitespace-nowrap has-[:disabled]:cursor-default has-[:disabled]:opacity-50 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-n-accent',
              fill ? 'min-w-0 flex-1 px-1' : 'px-3',
              option.value === value
                ? 'bg-n-ink font-bold text-n-bg'
                : 'hover:bg-n-surface',
            )}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={option.value === value}
              disabled={disabled}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            {option.label}
          </label>
        ))}
      </div>
    </div>
  )
}
