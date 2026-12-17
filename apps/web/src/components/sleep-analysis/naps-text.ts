import { hoursText } from '#/lib/sleep/nights'
import { clockOf } from './day-label'
import type { Column } from './sleep-columns'

/** A day's naps: `13:00〜13:40（0時間40分）`, or empty without any. */
export const napsText = (column: Column) =>
  column.naps
    .map(
      (n) =>
        `${clockOf(n.sleptAt)}〜${clockOf(n.wokeAt)}（${hoursText(n.hours)}）`,
    )
    .join('・')
