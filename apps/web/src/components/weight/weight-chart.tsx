import { dayLabel } from '#/components/sleep-analysis/day-label'
import { useShownWidth } from '#/components/sleep-analysis/use-shown-width'
import type { WeightRecord } from '#/lib/weight/weight-types'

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
 * The weights of the period as a line, the oldest on the left, across the
 * days from `from` to `to` (days without a record are skipped over).
 */
export function WeightChart({
  records,
  from,
  to,
}: {
  /** The records of the period, any order. */
  records: WeightRecord[]
  from: string
  to: string
}) {
  const [box, width] = useShownWidth(640)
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
    <figure className="mt-4 rounded-2xl border p-4">
      <figcaption className="text-sm font-medium">体重（kg）</figcaption>
      <svg
        ref={box}
        aria-label={`体重の移り変わり ${dayLabel(from)}〜${dayLabel(to)}`}
        className="mt-2 w-full overflow-visible"
        height={height}
        role="img"
        viewBox={`0 0 ${width} ${height}`}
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
        <path className="fill-none stroke-primary" strokeWidth={2} d={line} />
        {points.map((p) => (
          <circle
            key={p.id}
            className="fill-primary"
            cx={x(p.day)}
            cy={y(p.kg)}
            r={3}
          />
        ))}
        {[from, to].map((day, i) => (
          <text
            key={day}
            className="fill-muted-foreground text-[11px]"
            textAnchor={i ? 'end' : 'start'}
            x={i ? width : left}
            y={height - 6}
          >
            {dayLabel(day)}
          </text>
        ))}
      </svg>
    </figure>
  )
}
