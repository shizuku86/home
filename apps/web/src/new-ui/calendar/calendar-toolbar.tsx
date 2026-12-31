import { Check, ChevronLeft, ChevronRight } from 'lucide-react'

import type { CalendarView } from '#/lib/calendar/calendar-view'
import { recordKinds } from '#/lib/calendar/life-records'
import type { RecordKind } from '#/lib/calendar/life-records'
import { cn } from '#/lib/utils'
import { NewButton } from '../new-button'

import { textOf } from '#/lib/text/text'
import calendarText from '#/text/calendar.gen'

const say = textOf(calendarText)

/** What 前へ and 次へ move by in each view. */
const stepNames = {
  month: 'month',
  list: 'month',
  week: 'week',
  day: 'day',
} as const

/** The days shown, and the ways to others: 今日, before and after. */
export function CalendarSteps({
  title,
  view,
  onToday,
  onStep,
}: {
  title: string
  view: CalendarView
  onToday: () => void
  onStep: (by: -1 | 1) => void
}) {
  const step = stepNames[view]
  return (
    <div className="flex items-center gap-1 px-2 pt-2">
      <h2
        className="min-w-0 flex-1 px-2 text-n-lg font-bold"
        aria-live="polite"
      >
        {title}
      </h2>
      <NewButton
        look="secondary"
        className="h-8 shrink-0 px-3 text-n-sm"
        onClick={onToday}
      >
        {say('month.today')}
      </NewButton>
      <StepButton label={say(`${step}.previous`)} onClick={() => onStep(-1)}>
        <ChevronLeft aria-hidden="true" className="size-5" />
      </StepButton>
      <StepButton label={say(`${step}.next`)} onClick={() => onStep(1)}>
        <ChevronRight aria-hidden="true" className="size-5" />
      </StepButton>
    </div>
  )
}

function StepButton({
  label,
  onClick,
  children,
}: {
  label: string
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      className="grid size-9 shrink-0 place-items-center rounded-full hover:bg-n-surface focus-visible:outline-2 focus-visible:outline-n-accent"
      onClick={onClick}
    >
      {children}
    </button>
  )
}

/** 記録: which of 生活's records the calendar shows, a check box each. */
export function RecordChecks({
  hidden,
  onChange,
}: {
  hidden: RecordKind[]
  onChange: (hidden: RecordKind[]) => void
}) {
  return (
    <div
      role="group"
      aria-label={say('records')}
      className="flex flex-wrap items-center gap-x-2 gap-y-1 px-4 pb-1 sm:gap-x-3"
    >
      <span aria-hidden="true" className="text-n-xs font-bold text-n-muted">
        {say('records')}
      </span>
      {recordKinds.map((kind) => {
        const shown = !hidden.includes(kind)
        return (
          <label
            key={kind}
            className="relative inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-sm text-n-xs sm:gap-1.5 sm:text-n-sm has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-n-accent"
          >
            <input
              type="checkbox"
              className="sr-only"
              checked={shown}
              onChange={(event) =>
                onChange(
                  event.target.checked
                    ? hidden.filter((one) => one !== kind)
                    : [...hidden, kind],
                )
              }
            />
            <span
              aria-hidden="true"
              className={cn(
                'grid size-4 place-items-center rounded-sm border',
                !shown
                  ? 'border-n-muted'
                  : kind === 'sleep'
                    ? 'border-n-sleep bg-n-sleep text-white'
                    : 'border-n-ink bg-n-ink text-n-bg',
              )}
            >
              {shown && <Check className="size-3" strokeWidth={3} />}
            </span>
            {say(`record.${kind}`)}
          </label>
        )
      })}
    </div>
  )
}
