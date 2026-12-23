import { Check } from 'lucide-react'

import { cn } from '#/lib/utils'

import { textOf } from '#/lib/text/text'
import newLifeText from '#/text/new-life.gen'

const say = textOf(newLifeText)

export const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString('ja-JP', {
    hour: '2-digit',
    minute: '2-digit',
  })

/**
 * One line of the day, on a thread down the left as Twitter's replies
 * are: its mark (a check once done), its name and when it was done, and
 * what does it underneath.
 */
export function Row({
  label,
  doneAt,
  mark,
  check,
  state,
  last = false,
  children,
}: {
  label: string
  doneAt: string | undefined
  /** Shown in the circle while not done. */
  mark: React.ReactNode
  /** The circle is the checkbox, for a step done by checking it. */
  /** Said instead of when it was done (a count, say). */
  state?: string
  check?: {
    checked: boolean
    disabled: boolean
    onChange: (checked: boolean) => void
  }
  last?: boolean
  children?: React.ReactNode
}) {
  const done = check ? check.checked : !!doneAt
  const circle = cn(
    'relative z-[1] flex size-10 shrink-0 items-center justify-center rounded-full border-2',
    done
      ? 'border-n-ink bg-n-ink text-n-bg'
      : 'border-n-line bg-n-bg text-n-muted',
  )
  return (
    <li aria-label={label} className="relative flex gap-3">
      {/* The thread to the next line. */}
      {!last && (
        <span
          aria-hidden="true"
          className="absolute top-12 bottom-1 left-5 w-0.5 -translate-x-1/2 bg-n-line"
        />
      )}
      {check ? (
        <label
          className={cn(
            circle,
            'cursor-pointer hover:border-n-ink has-[:disabled]:cursor-default has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-n-accent',
          )}
        >
          <input
            type="checkbox"
            className="sr-only"
            checked={check.checked}
            disabled={check.disabled}
            onChange={(event) => check.onChange(event.target.checked)}
          />
          <span className="sr-only">{say('done')}</span>
          {done ? (
            <Check aria-hidden="true" className="size-5" strokeWidth={3} />
          ) : (
            mark
          )}
        </label>
      ) : (
        <span aria-hidden="true" className={circle}>
          {done ? (
            <Check aria-hidden="true" className="size-5" strokeWidth={3} />
          ) : (
            mark
          )}
        </span>
      )}
      <div className="min-w-0 flex-1 pb-6">
        <div className="flex min-h-10 flex-wrap items-center justify-between gap-x-3">
          <h3 className="text-n-lg font-bold">{label}</h3>
          <p
            data-testid="step-state"
            className={cn('text-n-sm', doneAt ? 'text-n-ink' : 'text-n-muted')}
          >
            {state ??
              (doneAt
                ? say('done-at', { clock: clock(doneAt) })
                : say('pending'))}
          </p>
        </div>
        {children && <div className="mt-1">{children}</div>}
      </div>
    </li>
  )
}
