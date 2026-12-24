import { useMemo, useState } from 'react'

import { useShownWidth } from '#/components/charts/use-shown-width'
import { clockOf, dayLabel } from '#/components/sleep-analysis/day-label'
import { napsText } from '#/components/sleep-analysis/naps-text'
import { columnsOf } from '#/components/sleep-analysis/sleep-columns'
import type { Column } from '#/components/sleep-analysis/sleep-columns'
import { useOwnSleeps } from '#/components/sleep-analysis/use-own-sleeps'
import { marksText } from '#/lib/night-events/night-marks'
import {
  averageClock,
  clockText,
  hoursText,
  nightsOf,
} from '#/lib/sleep/nights'
import { cn } from '#/lib/utils'
import { NewChoice } from '../../new-choice'

import { textOf } from '#/lib/text/text'
import newLifeRecordsText from '#/text/new-life-records.gen'

const say = textOf(newLifeRecordsText)

type Period = '7' | '30'

/**
 * 分析, at the top of 睡眠: over the last 7 or 30 sleep days, the average
 * sleep, bedtime and waking, how many days were recorded, and a bar per
 * day (naps on top, paler). The same reading as the current page's
 * (`components/sleep-analysis/`), drawn in the new UI's colours.
 */
export function NewSleepAnalysis({
  dayStartHour,
  revision,
}: {
  dayStartHour: number
  /** Changes when the records change: read again. */
  revision: number
}) {
  const own = useOwnSleeps(revision, false)
  const [period, setPeriod] = useState<Period>('7')
  const columns = useMemo(
    () =>
      own.records &&
      columnsOf(
        nightsOf(own.records, dayStartHour),
        Number(period),
        dayStartHour,
        own.marks,
      ),
    [own.records, own.marks, period, dayStartHour],
  )
  return (
    <section
      aria-label={say('sleep.analysis')}
      className="border-b border-n-line px-4 py-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-n-lg font-bold">{say('sleep.analysis')}</h2>
        <NewChoice<Period>
          legend={say('sleep.analysis.period')}
          legendHidden
          options={[
            { value: '7', label: say('sleep.analysis.period-7') },
            { value: '30', label: say('sleep.analysis.period-30') },
          ]}
          value={period}
          onChange={setPeriod}
        />
      </div>
      {own.failed ? (
        <p role="alert" className="mt-3 text-n-sm text-n-danger">
          {say('sleep.analysis.failed')}
        </p>
      ) : !columns ? (
        <p role="status" className="mt-3 text-n-sm text-n-muted">
          {say('sleep.analysis.loading')}
        </p>
      ) : (
        <Summary columns={columns} />
      )}
    </section>
  )
}

type Shown = 'chart' | 'table'

function Summary({ columns }: { columns: Column[] }) {
  const [shown, setShown] = useState<Shown>('chart')
  const nights = columns.flatMap((column) => column.nights)
  const slept = columns.filter((column) => column.hours !== null)
  const naps = columns.flatMap((column) => column.naps)
  const marked = marksText(columns.flatMap((column) => column.marks))
  const average = slept.length
    ? slept.reduce((sum, column) => sum + column.hours!, 0) / slept.length
    : undefined
  const bedtime = averageClock(nights.map((night) => night.sleptAt))
  const waking = averageClock(nights.map((night) => night.wokeAt))
  const tiles = [
    [
      say('sleep.analysis.average'),
      average === undefined ? '—' : hoursText(average),
    ],
    [
      say('sleep.analysis.bedtime'),
      bedtime === undefined ? '—' : clockText(bedtime),
    ],
    [
      say('sleep.analysis.waking'),
      waking === undefined ? '—' : clockText(waking),
    ],
    [
      say('sleep.analysis.days'),
      say('sleep.analysis.days-value', {
        count: slept.length,
        all: columns.length,
      }),
    ],
  ] as const
  return (
    <>
      <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {tiles.map(([label, value]) => (
          <div
            key={label}
            className="rounded-xl border border-n-line px-3 py-2"
          >
            <dt className="text-n-xs text-n-muted">{label}</dt>
            <dd className="mt-0.5 text-n-lg font-bold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      {!nights.length && (
        <p className="mt-3 text-n-sm text-n-muted">
          {say('sleep.analysis.none')}
        </p>
      )}
      {naps.length > 0 && (
        <p className="mt-2 text-n-sm" data-testid="sleep-naps">
          {say('sleep.analysis.naps', {
            count: naps.length,
            hours: hoursText(naps.reduce((sum, nap) => sum + nap.hours, 0)),
          })}
        </p>
      )}
      {marked && (
        <p className="mt-2 text-n-sm" data-testid="sleep-marks">
          {say('sleep.analysis.marks', { marks: marked })}
        </p>
      )}
      {(nights.length > 0 || naps.length > 0 || marked) && (
        <>
          <NewChoice<Shown>
            className="mt-3"
            legend={say('sleep.analysis.shown')}
            options={[
              { value: 'chart', label: say('sleep.analysis.shown-chart') },
              { value: 'table', label: say('sleep.analysis.shown-table') },
            ]}
            value={shown}
            onChange={setShown}
          />
          {shown === 'chart' ? (
            <Chart columns={columns} average={average} />
          ) : (
            <Table columns={columns} />
          )}
        </>
      )}
    </>
  )
}

/** A day as the chart says it: its sleep with the times, then its naps. */
function dayText(column: Column) {
  const night =
    column.hours === null
      ? say('sleep.analysis.no-record')
      : say('sleep.analysis.night', {
          hours: hoursText(column.hours),
          times: column.nights
            .map((n) =>
              say('sleep.analysis.span', {
                from: clockOf(n.sleptAt),
                to: clockOf(n.wokeAt),
              }),
            )
            .join(say('sleep.analysis.join')),
        })
  return column.napHours === null
    ? night
    : say('sleep.analysis.with-nap', {
        night,
        hours: hoursText(column.napHours),
      })
}

const height = 180
const top = 12
const bottom = 22
const left = 28

/** A bar from `base` up to `barTop`, its top corners rounded by `round`. */
const barPath = (
  x: number,
  width: number,
  base: number,
  barTop: number,
  round: number,
) => {
  const r = Math.min(round, base - barTop)
  return `M${x},${base} V${barTop + r} Q${x},${barTop} ${x + r},${barTop} H${x + width - r} Q${x + width},${barTop} ${x + width},${barTop + r} V${base} Z`
}

/**
 * Hours of sleep per day, the average as a dashed line, naps on top of
 * the night, paler. A day pointed at, focused or pressed is said above.
 */
function Chart({ columns, average }: { columns: Column[]; average?: number }) {
  const [active, setActive] = useState<number>()
  const [box, width] = useShownWidth(560)
  const most = Math.max(
    10,
    ...columns.map((column) =>
      Math.ceil((column.hours ?? 0) + (column.napHours ?? 0)),
    ),
  )
  const max = Math.ceil(most / 2) * 2
  const plot = height - top - bottom
  const step = (width - left) / columns.length
  const barWidth = Math.max(4, Math.min(32, step - 3))
  const y = (hours: number) => top + plot - (hours / max) * plot
  const ticks = Array.from({ length: max / 2 + 1 }, (_, i) => i * 2).filter(
    (tick) => max <= 12 || tick % 4 === 0,
  )
  const labelEvery = Math.max(1, Math.ceil(32 / step))
  const shown = active === undefined ? undefined : columns[active]
  return (
    <figure className="mt-3">
      <figcaption className="flex min-h-5 flex-wrap items-baseline justify-between gap-2 text-n-sm">
        <span className="font-bold">{say('sleep.analysis.chart-title')}</span>
        <span aria-live="polite" className="text-n-muted">
          {shown
            ? `${dayLabel(shown.day)} ${dayText(shown)}`
            : average === undefined
              ? ''
              : say('sleep.analysis.chart-average', {
                  hours: hoursText(average),
                })}
        </span>
      </figcaption>
      <svg
        ref={box}
        role="img"
        aria-label={say('sleep.analysis.chart')}
        className="mt-2 w-full overflow-visible"
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        onMouseLeave={() => setActive(undefined)}
      >
        {ticks.map((tick) => (
          <g key={tick}>
            <line
              className="stroke-n-line"
              x1={left}
              x2={width}
              y1={y(tick)}
              y2={y(tick)}
            />
            <text
              className="fill-n-muted text-[11px]"
              dominantBaseline="middle"
              textAnchor="end"
              x={left - 6}
              y={y(tick)}
            >
              {tick}
            </text>
          </g>
        ))}
        {average !== undefined && (
          <line
            className="stroke-n-muted"
            strokeDasharray="4 4"
            strokeWidth={1.5}
            x1={left}
            x2={width}
            y1={y(average)}
            y2={y(average)}
          />
        )}
        {columns.map((column, index) => {
          const x = left + index * step + (step - barWidth) / 2
          const r = Math.min(4, barWidth / 2)
          const base = top + plot
          const barTop = column.hours === null ? undefined : y(column.hours)
          const napBase = barTop ?? base
          const napTop =
            column.napHours === null
              ? undefined
              : y((column.hours ?? 0) + column.napHours)
          const on = active === index
          return (
            <g
              key={column.day}
              role="img"
              aria-label={`${dayLabel(column.day)} ${dayText(column)}`}
              tabIndex={0}
              className="cursor-pointer outline-none"
              onBlur={() => setActive(undefined)}
              onFocus={() => setActive(index)}
              onMouseEnter={() => setActive(index)}
              onClick={() => setActive(index)}
            >
              {/* A target the whole height of the day, wider than the bar. */}
              <rect
                fill="transparent"
                height={plot}
                width={step}
                x={left + index * step}
                y={top}
              />
              {barTop !== undefined && base - barTop > 0 && (
                <path
                  className={cn('fill-n-accent', !on && 'opacity-80')}
                  d={barPath(
                    x,
                    barWidth,
                    base,
                    barTop,
                    napTop === undefined ? r : 0,
                  )}
                />
              )}
              {napTop !== undefined && napBase - napTop > 0 && (
                <path
                  className={cn(
                    'fill-n-accent',
                    on ? 'opacity-50' : 'opacity-30',
                  )}
                  d={barPath(x, barWidth, napBase, napTop, r)}
                />
              )}
              {on && (
                <rect
                  className="fill-none stroke-n-accent"
                  height={plot}
                  rx={4}
                  strokeWidth={1.5}
                  width={step - 1}
                  x={left + index * step + 0.5}
                  y={top}
                />
              )}
              {(columns.length - 1 - index) % labelEvery === 0 && (
                <text
                  className="fill-n-muted text-[11px]"
                  textAnchor="middle"
                  x={left + index * step + step / 2}
                  y={height - 6}
                >
                  {Number(column.day.slice(8))}
                </text>
              )}
            </g>
          )
        })}
      </svg>
      <p className="mt-1 text-n-xs text-n-muted">
        {say('sleep.analysis.chart-hint')}
      </p>
    </figure>
  )
}

/** The days of the period as a table, the newest first. */
function Table({ columns }: { columns: Column[] }) {
  const join = say('sleep.analysis.join')
  const heads = [
    say('sleep.analysis.th-day'),
    say('sleep.analysis.th-hours'),
    say('sleep.analysis.th-slept'),
    say('sleep.analysis.th-woke'),
    say('sleep.analysis.th-naps'),
    say('sleep.analysis.th-marks'),
  ]
  return (
    <div
      data-no-swipe
      className="relative mt-3 w-0 min-w-full overflow-x-auto rounded-md border border-n-line"
    >
      <table
        aria-label={say('sleep.analysis.table')}
        className="w-full text-left text-n-sm tabular-nums"
      >
        <thead className="bg-n-surface text-n-xs text-n-muted">
          <tr>
            {heads.map((head) => (
              <th
                key={head}
                scope="col"
                className="px-3 py-2 font-bold whitespace-nowrap"
              >
                {head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[...columns].reverse().map((column) => (
            <tr key={column.day} className="border-t border-n-line">
              <th
                scope="row"
                className="px-3 py-2 font-normal whitespace-nowrap"
              >
                {dayLabel(column.day)}
              </th>
              <td className="px-3 py-2 whitespace-nowrap">
                {column.hours === null
                  ? say('sleep.analysis.no-record')
                  : hoursText(column.hours)}
              </td>
              <td className="px-3 py-2 whitespace-nowrap">
                {column.nights.map((n) => clockOf(n.sleptAt)).join(join)}
              </td>
              <td className="px-3 py-2 whitespace-nowrap">
                {column.nights.map((n) => clockOf(n.wokeAt)).join(join)}
              </td>
              <td className="px-3 py-2 whitespace-nowrap">
                {napsText(column)}
              </td>
              <td className="px-3 py-2 whitespace-nowrap">
                {marksText(column.marks)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
