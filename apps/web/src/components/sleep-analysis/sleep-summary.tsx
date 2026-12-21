import { marksText } from '#/lib/night-events/night-marks'
import { averageClock, clockText, hoursText } from '#/lib/sleep/nights'
import { SleepChart } from './sleep-chart'
import type { Column } from './sleep-columns'
import { SleepTable } from './sleep-table'

import { textOf } from '#/lib/text/text'
import sleepAnalysisText from '#/text/sleep-analysis.gen'

const say = textOf(sleepAnalysisText)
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
      {say('sleep-summary.p', { marked })}
    </p>
  )
  const slept = columns.filter((column) => column.hours !== null)
  const naps = columns.flatMap((column) => column.naps)
  const napLine = naps.length > 0 && (
    <p className="mt-3 text-sm" data-testid="sleep-naps">
      {say('sleep-summary.p-2', {
        length: naps.length,
        hoursText: hoursText(naps.reduce((sum, n) => sum + n.hours, 0)),
      })}
    </p>
  )
  if (!nights.length)
    return (
      <>
        <p className="mt-4 rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">
          {shared ? say('sleep-summary.p-3') : say('sleep-summary.p-4')}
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
    { label: say('sleep-summary.label'), value: hoursText(average) },
    { label: say('sleep-summary.label-2'), value: clockText(bedtime) },
    { label: say('sleep-summary.label-3'), value: clockText(waking) },
    {
      label: say('sleep-summary.label-4'),
      value: say('sleep-summary.value', {
        length: slept.length,
        length2: columns.length,
      }),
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
