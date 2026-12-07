import { useEffect, useMemo, useRef, useState } from 'react'

import { Loading } from '#/components/loading'
import { SegmentedControl } from '#/components/ui/segmented-control'
import { dateValue } from '#/lib/sleep/moment-input'
import {
  averageClock,
  clockText,
  hoursText,
  nightsOf,
} from '#/lib/sleep/nights'
import { sleepDayStart } from '#/lib/sleep/sleep-day'
import { sleepRequest, sleepRoute } from '#/lib/sleep/sleep-route'
import type { Night } from '#/lib/sleep/nights'
import type { SleepInput } from '#/lib/sleep/sleep-types'

const periods = [
  { value: '7', label: '7日' },
  { value: '30', label: '30日' },
] as const
type Period = (typeof periods)[number]['value']

const weekdays = ['日', '月', '火', '水', '木', '金', '土']
const dayLabel = (day: string) => {
  const [y, m, d] = day.split('-').map(Number)
  return `${m}/${d}（${weekdays[new Date(y, m - 1, d).getDay()]}）`
}
const clockOf = (date: Date) =>
  clockText(date.getHours() * 60 + date.getMinutes())

interface Column {
  day: string
  hours: number | null
  nights: Night[]
}

/** The sleep days of the period, the oldest first, with each one's sleep. */
function columnsOf(nights: Night[], days: number, dayStartHour: number) {
  const today = sleepDayStart(new Date(), dayStartHour)
  const columns: Column[] = []
  for (let i = days - 1; i >= 0; i--) {
    const date = new Date(today)
    date.setDate(date.getDate() - i)
    const day = dateValue(date)
    const own = nights.filter((night) => night.day === day)
    columns.push({
      day,
      nights: own,
      hours: own.length ? own.reduce((sum, n) => sum + n.hours, 0) : null,
    })
  }
  return columns
}

/** How long and when the person slept: averages and a bar per day. */
export function SleepAnalysis({
  dayStartHour,
  revision = 0,
  shared,
  title = '睡眠の分析',
}: {
  dayStartHour: number
  revision?: number
  /** Someone's records shared with this user: shown, not read here. */
  shared?: SleepInput[]
  title?: string
}) {
  const [own, setRecords] = useState<SleepInput[]>()
  const records = shared ?? own
  const [failed, setFailed] = useState(false)
  const [period, setPeriod] = useState<Period>('7')
  const where = sleepRoute.useStatus()

  useEffect(() => {
    if (shared) return
    let current = true
    sleepRequest<SleepInput[]>('?limit=100')
      .then((loaded) => {
        if (current) {
          setRecords(loaded)
          setFailed(false)
        }
      })
      .catch(() => {
        if (current) setFailed(true)
      })
    return () => {
      current = false
    }
  }, [revision, shared, where])

  const columns = useMemo(
    () =>
      records &&
      columnsOf(nightsOf(records, dayStartHour), Number(period), dayStartHour),
    [records, period, dayStartHour],
  )

  return (
    <section aria-labelledby="sleep-analysis" className="mt-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="sleep-analysis" className="text-xl font-semibold">
          {title}
        </h2>
        <SegmentedControl
          label="期間"
          labelHidden
          options={periods}
          value={period}
          onChange={setPeriod}
        />
      </div>
      {failed ? (
        <p className="mt-4 text-sm text-muted-foreground">
          記録を読み込めませんでした。一覧を更新して再試行してください。
        </p>
      ) : !columns ? (
        <Loading className="mt-4" />
      ) : (
        <Summary columns={columns} shared={!!shared} />
      )}
    </section>
  )
}

function Summary({ columns, shared }: { columns: Column[]; shared: boolean }) {
  const nights = columns.flatMap((column) => column.nights)
  const slept = columns.filter((column) => column.hours !== null)
  if (!nights.length)
    return (
      <p className="mt-4 rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">
        {shared
          ? 'この期間に、睡眠時間がわかる記録はありません。'
          : 'この期間に、睡眠時間がわかる記録はありません。「おやすみ」から「おはよう」までが睡眠時間になり、ここに出ます。'}
      </p>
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
      <Chart average={average} columns={columns} />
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
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  )
}

const height = 180
const top = 12
const bottom = 22
const left = 28

/** Hours of sleep per day, with the average as a dashed line. */
function Chart({ columns, average }: { columns: Column[]; average: number }) {
  const [active, setActive] = useState<number>()
  // Drawn at the width it is shown, so the labels keep their size.
  const box = useRef<SVGSVGElement>(null)
  const [width, setWidth] = useState(640)
  useEffect(() => {
    const svg = box.current
    if (!svg) return
    const observer = new ResizeObserver(([entry]) => {
      const measured = Math.round(entry.contentRect.width)
      if (measured > 0) setWidth(measured)
    })
    observer.observe(svg)
    return () => observer.disconnect()
  }, [])
  const most = Math.max(
    10,
    ...columns.map((column) => Math.ceil(column.hours ?? 0)),
  )
  const max = Math.ceil(most / 2) * 2
  const plot = height - top - bottom
  const step = (width - left) / columns.length
  const barWidth = Math.max(4, Math.min(36, step - 2))
  const y = (hours: number) => top + plot - (hours / max) * plot
  const ticks = Array.from({ length: max / 2 + 1 }, (_, i) => i * 2).filter(
    (tick) => max <= 12 || tick % 4 === 0,
  )
  // About one label per 36px.
  const labelEvery = Math.max(1, Math.ceil(36 / step))
  const shown = active === undefined ? undefined : columns[active]

  return (
    <figure className="mt-4 rounded-2xl border p-4">
      <figcaption className="flex min-h-6 flex-wrap items-baseline justify-between gap-2 text-sm">
        <span className="font-medium">睡眠時間（時間）</span>
        <span aria-live="polite" className="text-muted-foreground">
          {shown
            ? `${dayLabel(shown.day)} ${
                shown.hours === null
                  ? '記録なし'
                  : `${hoursText(shown.hours)}（${shown.nights
                      .map((n) => `${clockOf(n.sleptAt)}〜${clockOf(n.wokeAt)}`)
                      .join('、')}）`
              }`
            : `平均 ${hoursText(average)}`}
        </span>
      </figcaption>
      <svg
        ref={box}
        aria-label="日ごとの睡眠時間"
        className="mt-2 w-full overflow-visible"
        height={height}
        role="img"
        viewBox={`0 0 ${width} ${height}`}
        onMouseLeave={() => setActive(undefined)}
      >
        {ticks.map((tick) => (
          <g key={tick}>
            <line
              className="stroke-border"
              x1={left}
              x2={width}
              y1={y(tick)}
              y2={y(tick)}
            />
            <text
              className="fill-muted-foreground text-[11px]"
              dominantBaseline="middle"
              textAnchor="end"
              x={left - 6}
              y={y(tick)}
            >
              {tick}
            </text>
          </g>
        ))}
        <line
          className="stroke-muted-foreground"
          strokeDasharray="4 4"
          strokeWidth={1.5}
          x1={left}
          x2={width}
          y1={y(average)}
          y2={y(average)}
        />
        {columns.map((column, index) => {
          const x = left + index * step + (step - barWidth) / 2
          const barTop = column.hours === null ? undefined : y(column.hours)
          const r = Math.min(4, barWidth / 2)
          const base = top + plot
          return (
            <g
              key={column.day}
              aria-label={`${dayLabel(column.day)} ${
                column.hours === null ? '記録なし' : hoursText(column.hours)
              }`}
              className="outline-none"
              role="img"
              tabIndex={0}
              onBlur={() => setActive(undefined)}
              onFocus={() => setActive(index)}
              onMouseEnter={() => setActive(index)}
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
                  className={
                    active === index ? 'fill-primary' : 'fill-primary/80'
                  }
                  d={`M${x},${base} V${barTop + r} Q${x},${barTop} ${x + r},${barTop} H${x + barWidth - r} Q${x + barWidth},${barTop} ${x + barWidth},${barTop + r} V${base} Z`}
                />
              )}
              {active === index && (
                <rect
                  className="fill-none stroke-ring"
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
                  className="fill-muted-foreground text-[11px]"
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
    </figure>
  )
}
