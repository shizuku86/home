import { useState } from 'react'
import { hoursText } from '#/lib/sleep/nights'
import { clockOf, dayLabel } from './day-label'
import type { Column } from './sleep-columns'
import { useShownWidth } from './use-shown-width'

const height = 180
const top = 12
const bottom = 22
const left = 28

/** Hours of sleep per day, with the average as a dashed line. */
export function SleepChart({
  columns,
  average,
}: {
  columns: Column[]
  average: number
}) {
  const [active, setActive] = useState<number>()
  // Drawn at the width it is shown, so the labels keep their size.
  const [box, width] = useShownWidth(640)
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
