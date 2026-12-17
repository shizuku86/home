import { marksText } from '#/lib/night-events/night-marks'
import { averageClock, clockText, hoursText } from '#/lib/sleep/nights'
import { SleepChart } from './sleep-chart'
import type { Column } from './sleep-columns'
import { SleepTable } from './sleep-table'

/** The period's averages, its chart and its table. */
export function SleepSummary({
  columns,
  shared,
}: {
  columns: Column[]
  shared: boolean
}) {
  const nights = columns.flatMap((column) => column.nights)
  const marked = marksText(columns.flatMap((column) => column.marks))
  // Shown with or without sleeps to count.
  const markLine = marked && (
    <p className="mt-3 text-sm" data-testid="sleep-marks">
      この期間の夜の制限: {marked}
    </p>
  )
  const slept = columns.filter((column) => column.hours !== null)
  const naps = columns.flatMap((column) => column.naps)
  const napLine = naps.length > 0 && (
    <p className="mt-3 text-sm" data-testid="sleep-naps">
      この期間の昼寝: {naps.length}回・合わせて
      {hoursText(naps.reduce((sum, n) => sum + n.hours, 0))}
      （睡眠時間と平均には入れていません）
    </p>
  )
  if (!nights.length)
    return (
      <>
        <p className="mt-4 rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">
          {shared
            ? 'この期間に、睡眠時間がわかる記録はありません。'
            : 'この期間に、睡眠時間がわかる記録はありません。「おやすみ」から「おはよう」までが睡眠時間になり、ここに出ます。'}
        </p>
        {napLine}
        {markLine}
        {/* Naps alone are still shown by day. */}
        {naps.length > 0 && (
          <>
            <SleepChart columns={columns} />
            <SleepTable columns={columns} />
          </>
        )}
      </>
    )
  const average =
    slept.reduce((sum, column) => sum + column.hours!, 0) / slept.length
  const bedtime = averageClock(nights.map((night) => night.sleptAt))!
  const waking = averageClock(nights.map((night) => night.wokeAt))!
  const tiles = [
    { label: '平均睡眠時間', value: hoursText(average) },
    { label: '平均の就寝', value: clockText(bedtime) },
    { label: '平均の起床', value: clockText(waking) },
    {
      label: '記録した日',
      value: `${slept.length}/${columns.length}日`,
    },
  ]
  return (
    <>
      <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {tiles.map((tile) => (
          <div key={tile.label} className="rounded-2xl border p-4">
            <dt className="text-xs text-muted-foreground">{tile.label}</dt>
            <dd className="mt-1 text-2xl font-semibold tabular-nums">
              {tile.value}
            </dd>
          </div>
        ))}
      </dl>
      {napLine}
      {markLine}
      <SleepChart average={average} columns={columns} />
      <SleepTable columns={columns} />
    </>
  )
}
