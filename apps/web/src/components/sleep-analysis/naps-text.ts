import { hoursText } from '#/lib/sleep/nights'
import { clockOf } from './day-label'
import type { Column } from './sleep-columns'

import { textOf } from '#/lib/text/text'
import sleepAnalysisText from '#/text/sleep-analysis.gen'

const say = textOf(sleepAnalysisText)
/** A day's naps: `13:00〜13:40（0時間40分）`, or empty without any. */
export const napsText = (column: Column) =>
  column.naps
    .map((n) =>
      say('naps-text.text', {
        clockOf: clockOf(n.sleptAt),
        clockOf2: clockOf(n.wokeAt),
        hoursText: hoursText(n.hours),
      }),
    )
    .join(say('naps-text.join'))
