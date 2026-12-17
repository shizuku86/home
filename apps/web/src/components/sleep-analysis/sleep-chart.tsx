import { useState } from 'react'
import { hoursText } from '#/lib/sleep/nights'
import { clockOf, dayLabel } from './day-label'
import type { Column } from './sleep-columns'
import { useShownWidth } from './use-shown-width'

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
  // A bar shorter than its corners is rounded less.
  const r = Math.min(round, base - barTop)
  return `M${x},${base} V${barTop + r} Q${x},${barTop} ${x + r},${barTop} H${x + width - r} Q${x + width},${barTop} ${x + width},${barTop + r} V${base} Z`
}

/** A day as the chart tells it: its sleep, then its naps. */
function dayText(column: Column) {
  const night =
    column.hours === null
      ? '記録なし'
      : `${hoursText(column.hours)}（${column.nights
          .map((n) => `${clockOf(n.sleptAt)}〜${clockOf(n.wokeAt)}`)
          .join('、')}）`
  return column.napHours === null
    ? night
    : `${night}・昼寝 ${hoursText(column.napHours)}`
}

/**
 * Hours of sleep per day, with the average as a dashed line. Naps sit on
 * top of the night's sleep, paler.
 */
export function SleepChart({
  columns,
  average,
}: {
  columns: Column[]
  /** Left out when there is no night's sleep to average (naps alone). */
  average?: number
}) {
  const [active, setActive] = useState<number>()
  // Drawn at the width it is shown, so the labels keep their size.
  const [box, width] = useShownWidth(640)
  const most = Math.max(
    10,
    ...columns.map((column) =>
      Math.ceil((column.hours ?? 0) + (column.napHours ?? 0)),
    ),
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
            ? `${dayLabel(shown.day)} ${dayText(shown)}`
            : average === undefined
              ? ''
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
        {average !== undefined && (
          <line
            className="stroke-muted-foreground"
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
          return (
            <g
              key={column.day}
              aria-label={`${dayLabel(column.day)} ${
                column.hours === null ? '記録なし' : hoursText(column.hours)
              }${
                column.napHours === null
                  ? ''
                  : `・昼寝 ${hoursText(column.napHours)}`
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
                  className={
                    active === index ? 'fill-primary/50' : 'fill-primary/30'
                  }
                  d={barPath(x, barWidth, napBase, napTop, r)}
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
