import { dateKey } from '#/lib/clock/alarm'
import { currentLanguage } from '#/lib/text/language'
import { dateUnits, dayOf, daysBetween, moveDay } from '#/lib/utilities/dates'
import type { DateUnit } from '#/lib/utilities/dates'
import { createToolState } from '#/lib/utilities/tool-state'
import { cn } from '#/lib/utils'
import { NewChoice } from '../new-choice'
import { newFieldLook } from '../new-field-look'
import { NewSection } from '../new-section'

import { textOf } from '#/lib/text/text'
import newUtilitiesText from '#/text/new-utilities.gen'

const say = textOf(newUtilitiesText)

interface Dates {
  /** Null until chosen: today. */
  from: string | null
  to: string | null
  start: string | null
  amount: string
  unit: DateUnit
  direction: 'after' | 'before'
}
const dates = createToolState<Dates>({
  from: null,
  to: null,
  start: null,
  amount: '100',
  unit: 'day',
  direction: 'after',
})
const set = (part: Partial<Dates>) =>
  dates.change((current) => ({ ...current, ...part }))

const showDay = (day: Date) =>
  new Intl.DateTimeFormat(currentLanguage(), {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    weekday: 'short',
    timeZone: 'UTC',
  }).format(day)

/** The days between two, and the day so many days, weeks, months or years away. */
export function DatesTool() {
  const state = dates.useValue()
  const today = dateKey(new Date())
  const from = state.from ?? today
  const to = state.to ?? today
  const start = state.start ?? today
  return (
    <div className="px-4">
      <NewSection heading={say('between.heading')}>
        <div className="grid grid-cols-2 gap-2">
          <DayField
            label={say('between.from')}
            value={from}
            onChange={(value) => set({ from: value })}
          />
          <DayField
            label={say('between.to')}
            value={to}
            onChange={(value) => set({ to: value })}
          />
        </div>
        <div role="status" className="mt-4 min-h-24">
          <Between from={dayOf(from)} to={dayOf(to)} />
        </div>
      </NewSection>
      <NewSection heading={say('move.heading')}>
        <div className="grid grid-cols-2 gap-2">
          <DayField
            label={say('move.from')}
            value={start}
            onChange={(value) => set({ start: value })}
          />
          <label className="flex min-w-0 flex-col gap-1 text-n-sm">
            {say('move.amount')}
            <input
              value={state.amount}
              inputMode="numeric"
              autoComplete="off"
              onChange={(event) => set({ amount: event.target.value })}
              className={cn(newFieldLook, 'w-full text-n-body tabular-nums')}
            />
          </label>
        </div>
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2">
          <NewChoice
            legend={say('move.unit')}
            options={dateUnits.map((value) => ({
              value,
              label: say(`move.${value}`),
            }))}
            value={state.unit}
            onChange={(unit) => set({ unit })}
          />
          <NewChoice
            legend={say('move.direction')}
            options={(['after', 'before'] as const).map((value) => ({
              value,
              label: say(`move.${value}`),
            }))}
            value={state.direction}
            onChange={(direction) => set({ direction })}
          />
        </div>
        <div role="status" className="mt-4 min-h-10">
          <Moved start={dayOf(start)} state={state} />
        </div>
      </NewSection>
    </div>
  )
}

function DayField({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (value: string) => void
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1 text-n-sm">
      {label}
      <input
        type="date"
        min="0001-01-01"
        max="9999-12-31"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={cn(newFieldLook, 'w-full min-w-0 text-n-body')}
      />
    </label>
  )
}

const noteLook = 'text-n-sm text-n-muted'
const answerLook = 'text-n-2xl font-bold tabular-nums'

function Between({ from, to }: { from?: Date; to?: Date }) {
  if (!from || !to) return <p className={noteLook}>{say('dates.pick')}</p>
  const between = daysBetween(from, to)
  const days = Math.abs(between)
  const number = new Intl.NumberFormat(currentLanguage())
  return (
    <>
      <p className={answerLook}>
        {say('between.result', { days: number.format(days) })}
      </p>
      <p className={cn('mt-1', noteLook)}>
        {say('between.weeks', {
          weeks: number.format(Math.floor(days / 7)),
          days: days % 7,
        })}
      </p>
      <p className={noteLook}>
        {say('between.inclusive', { days: number.format(days + 1) })}
      </p>
      {between < 0 && <p className={noteLook}>{say('between.before')}</p>}
    </>
  )
}

function Moved({ start, state }: { start?: Date; state: Dates }) {
  if (!start) return <p className={noteLook}>{say('dates.pick')}</p>
  const amount = state.amount.normalize('NFKC').trim()
  if (!/^\d{1,5}$/.test(amount))
    return <p className="text-n-sm text-n-danger">{say('move.invalid')}</p>
  const day = moveDay(
    start,
    Number(amount) * (state.direction === 'after' ? 1 : -1),
    state.unit,
  )
  return day ? (
    <p className={answerLook}>{showDay(day)}</p>
  ) : (
    <p className="text-n-sm text-n-danger">{say('move.beyond')}</p>
  )
}
