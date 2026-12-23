import { dayLabel } from '#/components/sleep-analysis/day-label'
import { useShownWidth } from '#/components/charts/use-shown-width'
import type { WeightRecord } from '#/lib/weight/weight-types'

import { textOf } from '#/lib/text/text'
import newLifeRecordsText from '#/text/new-life-records.gen'

const say = textOf(newLifeRecordsText)
const height = 180
const top = 12
const bottom = 22
const left = 36

const dayMs = 86_400_000
const msOf = (day: string) => {
  const [y, m, d] = day.split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}

/**
 * The weights of the period as a line in the new UI's colours, the oldest
 * on the left, across the days from `from` to `to` (days without a record
 * are skipped over). As the current page's chart draws it.
 */
export function NewWeightChart({
  records,
  from,
  to,
}: {
  records: WeightRecord[]
  from: string
  to: string
}) {
  const [box, width] = useShownWidth(560)
  const points = [...records].sort((a, b) => a.day.localeCompare(b.day))
  const kgs = points.map((p) => p.kg)
  const low = Math.floor(Math.min(...kgs) - 1)
  const high = Math.ceil(Math.max(...kgs) + 1)
  const plot = height - top - bottom
  const span = Math.max(1, (msOf(to) - msOf(from)) / dayMs)
  const x = (day: string) =>
    left + ((msOf(day) - msOf(from)) / dayMs / span) * (width - left - 8) + 4
  const y = (kg: number) => top + plot - ((kg - low) / (high - low)) * plot
  const step = Math.max(1, Math.ceil((high - low) / 4))
  const ticks: number[] = []
  for (let t = low; t <= high; t += step) ticks.push(t)
  const line = points
    .map((p, i) => `${i ? 'L' : 'M'}${x(p.day)},${y(p.kg)}`)
    .join(' ')
  return (
    <svg
      ref={box}
      role="img"
      aria-label={say('weight.chart', {
        from: dayLabel(from),
        to: dayLabel(to),
      })}
      className="mt-3 w-full overflow-visible"
      height={height}
      viewBox={`0 0 ${width} ${height}`}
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
      <path className="fill-none stroke-n-accent" strokeWidth={2} d={line} />
      {points.map((p) => (
        <circle
          key={p.id}
          className="fill-n-accent"
          cx={x(p.day)}
          cy={y(p.kg)}
          r={3}
        />
      ))}
      {[from, to].map((day, i) => (
        <text
          key={day}
          className="fill-n-muted text-[11px]"
          textAnchor={i ? 'end' : 'start'}
          x={i ? width : left}
          y={height - 6}
        >
          {dayLabel(day)}
        </text>
      ))}
    </svg>
  )
}
