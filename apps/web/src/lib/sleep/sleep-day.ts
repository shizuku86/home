import type { SleepRecord } from './sleep-types'

/** When the sleep day holding `now` began. */
export function sleepDayStart(now: Date, dayStartHour: number) {
  const start = new Date(now)
  start.setHours(dayStartHour, 0, 0, 0)
  if (start > now) start.setDate(start.getDate() - 1)
  return start
}

/** When the sleep day beginning at `start` ends (a local date step). */
export function sleepDayEnd(start: Date) {
  const end = new Date(start)
  end.setDate(end.getDate() + 1)
  end.setHours(start.getHours(), 0, 0, 0)
  return end
}

/** Whether anything is recorded within the sleep day that began at `start`. */
export function recordedSince(records: SleepRecord[], start: Date) {
  const from = start.getTime(),
    to = sleepDayEnd(start).getTime()
  return records.some((record) =>
    [record.sleptAt, record.wokeAt].some((time) => {
      if (time === null) return false
      const at = Date.parse(time)
      return at >= from && at < to
    }),
  )
}

/** Mornings say おはよう first; afternoons and nights おやすみ. */
export function morning(now: Date, dayStartHour: number) {
  const hours =
    (now.getTime() - sleepDayStart(now, dayStartHour).getTime()) / 3_600_000
  return hours < 10
}
