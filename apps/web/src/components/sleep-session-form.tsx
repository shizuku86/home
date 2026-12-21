import { useId, useState } from 'react'

import { inputClassName } from '#/components/auth-card'
import { Button } from '#/components/ui/button'
import { dateValue, joinDateTime, timeValue } from '#/lib/sleep/moment-input'
import type { SleepInput, SleepRecord } from '#/lib/sleep/sleep-types'

import { textOf } from '#/lib/text/text'
import appText from '#/text/app.gen'

const say = textOf(appText)
const hour = 3_600_000
const minute = 60_000
// The shared input style is full width; these sit side by side.
const field = inputClassName.replace('w-full', '')

interface Moment {
  date: string
  time: string
  /** Set by hand: no longer moved to follow the other end. */
  dateTouched: boolean
}

function momentOf(value: string | null): Moment {
  const date = value ? new Date(value) : new Date()
  return {
    date: dateValue(date),
    time: value ? timeValue(date) : '',
    dateTouched: !!value,
  }
}

const addDays = (date: Date, days: number) => {
  const next = new Date(date)
  next.setDate(next.getDate() + days)
  return next
}

/**
 * When the sleep began and ended, from what was typed:
 * - a start time still to come, with its date left alone, is last night's;
 * - an end time with its date left alone follows the start (the next day
 *   when the clock is earlier than the start);
 * - with the length of the sleep given instead, the end is start + length.
 */
function resolve(
  start: Moment,
  end: Moment,
  length: { hours: string; minutes: string },
  lead: 'end' | 'length',
  isNew: boolean,
  now: Date,
) {
  let startAt = start.time ? joinDateTime(start.date, start.time) : null
  if (startAt && isNew && !start.dateTouched && startAt > now)
    startAt = addDays(startAt, -1)
  const lengthMs =
    length.hours || length.minutes
      ? Number(length.hours || 0) * hour + Number(length.minutes || 0) * minute
      : null
  let endAt: Date | null | undefined = null
  if (lead === 'length') {
    if (startAt && lengthMs) endAt = new Date(startAt.getTime() + lengthMs)
  } else if (end.time) {
    if (end.dateTouched) endAt = joinDateTime(end.date, end.time)
    else {
      endAt = joinDateTime(startAt ? dateValue(startAt) : end.date, end.time)
      if (endAt && startAt && endAt <= startAt) endAt = addDays(endAt, 1)
      if (endAt && !startAt && isNew && endAt > now) endAt = addDays(endAt, -1)
    }
  }
  return { startAt, endAt }
}

/**
 * One sleep: when it began (おやすみ) and when it ended (おはよう), or how
 * long it lasted. Either end may be left empty.
 */
export function SleepSessionForm({
  record,
  busy,
  submitLabel,
  onCancel,
  onSave,
}: {
  record?: SleepRecord
  busy: boolean
  submitLabel: string
  onCancel?: () => void
  onSave: (input: SleepInput) => void
}) {
  const isNew = !record
  const [start, setStart] = useState(() => momentOf(record?.sleptAt ?? null))
  const [end, setEnd] = useState(() => momentOf(record?.wokeAt ?? null))
  const [length, setLength] = useState({ hours: '', minutes: '' })
  const [lead, setLead] = useState<'end' | 'length'>('end')
  const [nap, setNap] = useState(record?.nap === true)
  const [error, setError] = useState('')
  const ids = useId()
  const now = new Date()
  const { startAt, endAt } = resolve(start, end, length, lead, isNew, now)
  const shownStart = startAt
    ? { date: dateValue(startAt), time: timeValue(startAt) }
    : start
  const shownEnd = endAt
    ? { date: dateValue(endAt), time: timeValue(endAt) }
    : lead === 'length'
      ? { date: end.date, time: '' }
      : end
  const span =
    startAt && endAt && endAt > startAt
      ? Math.round((endAt.getTime() - startAt.getTime()) / minute)
      : undefined
  const shownLength =
    lead === 'length'
      ? length
      : span === undefined
        ? { hours: '', minutes: '' }
        : { hours: String(Math.floor(span / 60)), minutes: String(span % 60) }

  // Typing in one end keeps the other as it is now shown.
  const keepEnd = () => ({ ...end, ...shownEnd })

  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        if (startAt === undefined || endAt === undefined) {
          setError(say('sleep-session-form.set-error'))
          return
        }
        if (!startAt && !endAt) {
          setError(say('sleep-session-form.set-error-2'))
          return
        }
        if (startAt && endAt && endAt <= startAt) {
          setError(say('sleep-session-form.set-error-3'))
          return
        }
        if ((startAt && startAt > now) || (endAt && endAt > now)) {
          setError(say('sleep-session-form.set-error-4'))
          return
        }
        setError('')
        onSave({
          sleptAt: startAt?.toISOString() ?? null,
          wokeAt: endAt?.toISOString() ?? null,
          nap,
        })
      }}
    >
      <fieldset disabled={busy} className="grid gap-4">
        <fieldset className="grid gap-1">
          <legend className="mb-1.5 text-sm font-medium">
            {say('sleep-buttons.button-2')}
          </legend>
          <div className="flex flex-wrap gap-2">
            <input
              aria-label={say('sleep-session-form.aria-label')}
              className={`${field} w-32`}
              type="time"
              value={shownStart.time}
              onChange={(event) => {
                if (lead === 'end') setEnd(keepEnd())
                setStart({ ...start, ...shownStart, time: event.target.value })
              }}
            />
            <input
              aria-label={say('sleep-session-form.aria-label-2')}
              className={`${field} w-40`}
              type="date"
              value={shownStart.date}
              onChange={(event) => {
                if (lead === 'end') setEnd(keepEnd())
                setStart({
                  ...start,
                  date: event.target.value,
                  dateTouched: true,
                })
              }}
            />
          </div>
        </fieldset>
        <fieldset className="grid gap-1">
          <legend className="mb-1.5 text-sm font-medium">
            {say('sleep-session-form.legend')}
          </legend>
          <div className="flex items-center gap-2">
            <input
              aria-label={say('sleep-session-form.aria-label-3')}
              className={`${field} w-20`}
              id={`${ids}-hours`}
              inputMode="numeric"
              min={0}
              type="number"
              value={shownLength.hours}
              onChange={(event) => {
                setLead('length')
                setLength({ ...shownLength, hours: event.target.value })
              }}
            />
            <label className="shrink-0 text-sm" htmlFor={`${ids}-hours`}>
              {say('sleep-session-form.label')}
            </label>
            <input
              aria-label={say('sleep-session-form.aria-label-4')}
              className={`${field} w-20`}
              id={`${ids}-minutes`}
              inputMode="numeric"
              max={59}
              min={0}
              type="number"
              value={shownLength.minutes}
              onChange={(event) => {
                setLead('length')
                setLength({ ...shownLength, minutes: event.target.value })
              }}
            />
            <label className="shrink-0 text-sm" htmlFor={`${ids}-minutes`}>
              {say('sleep-session-form.label-2')}
            </label>
          </div>
        </fieldset>
        <fieldset className="grid gap-1">
          <legend className="mb-1.5 text-sm font-medium">
            {say('sleep-buttons.button')}
          </legend>
          <div className="flex flex-wrap gap-2">
            <input
              aria-label={say('sleep-session-form.aria-label-5')}
              className={`${field} w-32`}
              type="time"
              value={shownEnd.time}
              onChange={(event) => {
                setLead('end')
                setEnd({ ...keepEnd(), time: event.target.value })
              }}
            />
            <input
              aria-label={say('sleep-session-form.aria-label-6')}
              className={`${field} w-40`}
              type="date"
              value={shownEnd.date}
              onChange={(event) => {
                setLead('end')
                setEnd({
                  ...keepEnd(),
                  date: event.target.value,
                  dateTouched: true,
                })
              }}
            />
          </div>
        </fieldset>
        <label className="flex items-center gap-2 text-sm">
          <input
            checked={nap}
            className="size-4"
            type="checkbox"
            onChange={(event) => setNap(event.target.checked)}
          />
          {say('sleep-session-form.label-3')}
        </label>
      </fieldset>
      <p className="text-xs text-muted-foreground">
        {say('sleep-session-form.p')}
      </p>
      {error && (
        <p role="alert" className="text-sm text-red-800">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        {onCancel && (
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={onCancel}
          >
            {say('sleep-session-form.button')}
          </Button>
        )}
        <Button type="submit" disabled={busy}>
          {busy ? say('sleep-session-form.button-2') : submitLabel}
        </Button>
      </div>
    </form>
  )
}
