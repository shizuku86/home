import { ChecksTable } from '#/components/day-checks/checks-table'
import { recentDays } from '#/lib/day-checks/recent-days'
import { morningSteps } from '#/lib/routine/routine-morning'
import type { MorningRecords } from '#/lib/routine/routine-morning'

import { textOf } from '#/lib/text/text'
import routineText from '#/text/routine.gen'

const say = textOf(routineText)
/** How many mornings the table shows. */
const MORNINGS_SHOWN = 14

/** The latest mornings: which steps were done, and when. */
export function RoutineHistory({
  today,
  records,
}: {
  today: string
  records: MorningRecords
}) {
  return (
    <ChecksTable
      title={say('routine-history.title')}
      columns={records.steps}
      rows={recentDays(today, MORNINGS_SHOWN).map((day) => ({
        day,
        done: morningSteps(day, records).map((s) => s.doneAt),
      }))}
    />
  )
}
