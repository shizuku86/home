import { marksText } from '#/lib/night-events/night-marks'
import { hoursText } from '#/lib/sleep/nights'
import { clockOf, dayLabel } from './day-label'
import { napsText } from './naps-text'
import type { Column } from './sleep-columns'

import { textOf } from '#/lib/text/text'
import sleepAnalysisText from '#/text/sleep-analysis.gen'

const say = textOf(sleepAnalysisText)
/** The days of the period as a table, the newest first. */
export function SleepTable({ columns }: { columns: Column[] }) {
  return (
    <details className="mt-3 text-sm">
      <summary className="cursor-pointer text-muted-foreground">
        {say('sleep-table.summary')}
      </summary>
      <table className="mt-2 w-full text-left tabular-nums">
        <thead className="text-xs text-muted-foreground">
          <tr>
            <th className="py-1 font-medium">{say('sleep-table.day')}</th>
            <th className="py-1 font-medium">{say('sleep-table.th')}</th>
            <th className="py-1 font-medium">{say('sleep-table.th-2')}</th>
            <th className="py-1 font-medium">{say('sleep-table.th-3')}</th>
            <th className="py-1 font-medium">{say('sleep-table.th-4')}</th>
            <th className="py-1 font-medium">{say('sleep-table.th-5')}</th>
          </tr>
        </thead>
        <tbody>
          {[...columns].reverse().map((column) => (
            <tr key={column.day} className="border-t">
              <td className="py-1">{dayLabel(column.day)}</td>
              <td className="py-1">
                {column.hours === null
                  ? say('sleep-chart.night')
                  : hoursText(column.hours)}
              </td>
              <td className="py-1">
                {column.nights
                  .map((n) => clockOf(n.sleptAt))
                  .join(say('naps-text.join'))}
              </td>
              <td className="py-1">
                {column.nights
                  .map((n) => clockOf(n.wokeAt))
                  .join(say('naps-text.join'))}
              </td>
              <td className="py-1">{napsText(column)}</td>
              <td className="py-1">{marksText(column.marks)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  )
}
