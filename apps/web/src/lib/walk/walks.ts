import { addDays } from '../calendar/calendar-days'
import { morningOf } from '../routine/routine-morning'
import type { Walk } from './walk-types'

const MINUTE = 60_000

/** No walk is longer: one not come back from by then was forgotten. */
export const WALK_MOST_MS = 12 * 60 * MINUTE

/** Whether it is still being walked at `now`. */
export const isOut = (walk: Pick<Walk, 'startedAt' | 'endedAt'>, now: number) =>
  walk.endedAt === null && now - walk.startedAt < WALK_MOST_MS

/** The day it is of: 生活's, which begins at the hour set for it. */
export const dayOfWalk = (walk: Pick<Walk, 'startedAt'>, startHour: number) =>
  morningOf(new Date(walk.startedAt), startHour)

/** Its whole minutes, below one said as 1; none without its end. */
export const minutesOf = (walk: Pick<Walk, 'startedAt' | 'endedAt'>) =>
  walk.endedAt === null
    ? undefined
    : Math.max(1, Math.floor((walk.endedAt - walk.startedAt) / MINUTE))

export const totalMinutes = (walks: Walk[]) =>
  walks.reduce((sum, walk) => sum + (minutesOf(walk) ?? 0), 0)

/** The walks of the `days` days up to `today`: how many, on how many days. */
export function walkPeriod(
  walks: Walk[],
  days: number,
  today: string,
  startHour: number,
) {
  const from = addDays(today, 1 - days)
  const within = walks.filter((walk) => {
    const day = dayOfWalk(walk, startHour)
    return day >= from && day <= today
  })
  return {
    count: within.length,
    days: new Set(within.map((walk) => dayOfWalk(walk, startHour))).size,
    minutes: totalMinutes(within),
  }
}
