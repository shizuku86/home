import { marksText } from '#/lib/night-events/night-marks'
import { hoursText } from '#/lib/sleep/nights'
import { clockOf, dayLabel } from './day-label'
import { napsText } from './naps-text'
import type { Column } from './sleep-columns'

/** The days of the period as a table, the newest first. */
export function SleepTable({ columns }: { columns: Column[] }) {
  return (
    <details className="mt-3 text-sm">
      <summary className="cursor-pointer text-muted-foreground">
        表で見る
      </summary>
      <table className="mt-2 w-full text-left tabular-nums">
        <thead className="text-xs text-muted-foreground">
          <tr>
            <th className="py-1 font-medium">日</th>
            <th className="py-1 font-medium">睡眠時間</th>
            <th className="py-1 font-medium">おやすみ</th>
            <th className="py-1 font-medium">おはよう</th>
            <th className="py-1 font-medium">昼寝</th>
            <th className="py-1 font-medium">夜の制限</th>
          </tr>
        </thead>
        <tbody>
          {[...columns].reverse().map((column) => (
            <tr key={column.day} className="border-t">
              <td className="py-1">{dayLabel(column.day)}</td>
              <td className="py-1">
                {column.hours === null ? '記録なし' : hoursText(column.hours)}
              </td>
              <td className="py-1">
                {column.nights.map((n) => clockOf(n.sleptAt)).join('・')}
              </td>
              <td className="py-1">
                {column.nights.map((n) => clockOf(n.wokeAt)).join('・')}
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
