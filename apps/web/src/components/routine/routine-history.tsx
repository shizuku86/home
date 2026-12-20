import { ChecksTable } from '#/components/day-checks/checks-table'
import { recentDays } from '#/lib/day-checks/recent-days'
import { morningSteps } from '#/lib/routine/routine-morning'
import type { MorningRecords } from '#/lib/routine/routine-morning'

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
      title="最近の朝"
      columns={records.steps}
      rows={recentDays(today, MORNINGS_SHOWN).map((day) => ({
        day,
        done: morningSteps(day, records).map((s) => s.doneAt),
      }))}
    />
  )
}
