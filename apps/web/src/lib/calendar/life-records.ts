import type { DayChecks } from '../day-checks/day-checks-types'
import { mealText } from '../food/food-items'
import type { FoodView } from '../food/food-types'
import { eveningPlan } from '../routine/evening-stage'
import type { MorningRecords } from '../routine/routine-morning'
import { dateValue, joinDateTime, timeValue } from '../sleep/moment-input'
import { sleepDayEnd } from '../sleep/sleep-day'
import type { SleepRecord } from '../sleep/sleep-types'
import type { Chore } from '../cleaning/cleaning-types'

// What was done, for the calendar (docs/calendar.md): worked out from the
// records of 生活 each time they are read. Nothing is copied into the
// calendar, so a record corrected on its own page is right here too.

export const recordKinds = [
  'sleep',
  'routine',
  'evening',
  'cleaning',
  'meal',
  'weight',
] as const
export type RecordKind = (typeof recordKinds)[number]

/** Those made of checks on a list. */
type CheckKind = 'routine' | 'evening' | 'cleaning'

interface RecordBase {
  key: string
  /**
   * A wall-clock time of this device (`2026-12-26T23:30`), or a day
   * (`2026-12-26`) when only the day is known.
   */
  start: string
  /** As `start`; the same as it for one moment (or one day). */
  end: string
}

export type LifeRecord = RecordBase &
  (
    | {
        kind: 'sleep'
        nap: boolean
        /** Asleep now: `end` is now. */
        ongoing: boolean
        /** The time never recorded: only the other one is shown. */
        missing?: 'start' | 'end'
        /** How long, in minutes of real time; undefined with one missing. */
        minutes?: number
      }
    | {
        kind: CheckKind
        /** What was checked, in order; undefined for one since removed. */
        items: { label: string | undefined; at: string }[]
      }
    | { kind: 'meal'; text: string; amount: number }
    | { kind: 'weight'; kg: number }
  )

/** Everything read from 生活's health records. */
export interface HealthSources extends MorningRecords {
  chores: Chore[]
  cleaned: DayChecks[]
}

/** Checks this close to each other are shown as one. */
const TOGETHER_MS = 30 * 60_000
/** A night without its waking is still going on for this long. */
const ONGOING_MS = 24 * 3_600_000

const wall = (date: Date) => `${dateValue(date)}T${timeValue(date)}`

/** Whether the time of day of a record is known. */
export const isTimed = (item: { start: string }) => item.start.length > 10

function sleepsOf(sleeps: SleepRecord[], now: Date): LifeRecord[] {
  return sleeps.flatMap((sleep, index): LifeRecord[] => {
    const slept = sleep.sleptAt ? new Date(sleep.sleptAt) : undefined
    const woke = sleep.wokeAt ? new Date(sleep.wokeAt) : undefined
    const base = {
      kind: 'sleep' as const,
      key: `sleep:${sleep.id}`,
      nap: sleep.nap === true,
    }
    const lasting = (from: Date, to: Date, ongoing: boolean): LifeRecord[] => [
      {
        ...base,
        start: wall(from),
        end: wall(to),
        ongoing,
        minutes: Math.round((to.getTime() - from.getTime()) / 60_000),
      },
    ]
    if (slept && woke) return lasting(slept, woke, false)
    if (slept) {
      // The latest record is first: only it can still be going on.
      const since = now.getTime() - slept.getTime()
      if (index === 0 && since >= 0 && since < ONGOING_MS)
        return lasting(slept, now, true)
      const at = wall(slept)
      return [{ ...base, start: at, end: at, ongoing: false, missing: 'end' }]
    }
    if (!woke) return []
    const at = wall(woke)
    return [{ ...base, start: at, end: at, ongoing: false, missing: 'start' }]
  })
}

/**
 * A list's checks, those within half an hour of the one before as one
 * record. A check belongs to its (sleep) day: one made later, for a day
 * gone by, says nothing of when it was done, so only the day is shown.
 */
function checksOf(
  kind: CheckKind,
  days: DayChecks[],
  items: { id: string; label: string }[],
  dayStartHour: number,
): LifeRecord[] {
  const labels = new Map(items.map((item) => [item.id, item.label]))
  return days.flatMap((day) => {
    const from = joinDateTime(day.day, `${dayStartHour}:00`)
    if (!from) return []
    const to = sleepDayEnd(from).getTime()
    const done = Object.entries(day.done)
      .map(([id, at]) => ({ label: labels.get(id), at: Date.parse(at) }))
      .sort((a, b) => a.at - b.at)
    const groups: (typeof done)[] = []
    const later: typeof done = []
    for (const check of done) {
      if (!(check.at >= from.getTime() && check.at < to)) {
        later.push(check)
        continue
      }
      const last = groups.at(-1)
      if (last && check.at - last[last.length - 1].at <= TOGETHER_MS)
        last.push(check)
      else groups.push([check])
    }
    const shown = (group: typeof done) =>
      group.map(({ label, at }) => ({ label, at: wall(new Date(at)) }))
    const records = groups.map((group): LifeRecord => {
      const checked = shown(group)
      const start = checked[0].at
      return {
        kind,
        key: `${kind}:${day.day}:${start}`,
        start,
        end: checked[checked.length - 1].at,
        items: checked,
      }
    })
    if (later.length)
      records.push({
        kind,
        key: `${kind}:${day.day}`,
        start: day.day,
        end: day.day,
        items: shown(later),
      })
    return records
  })
}

/**
 * The mornings' days hold more than the steps checked: the evening's
 * (`evening:teeth`) and which screens were left (`screen:water`,
 * `morning:done`), nothing that was done. A step's own ID has no colon.
 */
const daysWith = (days: DayChecks[], keep: (id: string) => boolean) =>
  days.map((day) => ({
    ...day,
    done: Object.fromEntries(
      Object.entries(day.done).filter(([id]) => keep(id)),
    ),
  }))

const eveningItems = () =>
  eveningPlan().flatMap((task) =>
    task.kind === 'check' ? [{ id: task.mark, label: task.label }] : [],
  )

/** What the health records say was done, at `now`. */
export function healthRecordsOf(
  sources: HealthSources,
  now: Date,
): LifeRecord[] {
  return [
    ...sleepsOf(sources.sleeps, now),
    ...checksOf(
      'routine',
      daysWith(sources.days, (id) => !id.includes(':')),
      sources.steps,
      sources.dayStartHour,
    ),
    ...checksOf(
      'evening',
      daysWith(sources.days, (id) => id.startsWith('evening:')),
      eveningItems(),
      sources.dayStartHour,
    ),
    ...checksOf(
      'cleaning',
      sources.cleaned,
      sources.chores,
      sources.dayStartHour,
    ),
    ...sources.weights.map(({ id, day, kg }): LifeRecord => ({
      kind: 'weight',
      key: `weight:${id}`,
      start: day,
      end: day,
      kg,
    })),
  ]
}

/** The meals: a meal keeps its day, not the time it was eaten. */
export const mealRecordsOf = (meals: FoodView[]): LifeRecord[] =>
  meals.map((meal) => ({
    kind: 'meal',
    key: `meal:${meal.id}`,
    start: meal.recordedOn,
    end: meal.recordedOn,
    text: mealText(meal),
    amount: meal.amount,
  }))
