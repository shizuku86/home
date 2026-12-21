/**
 * A chart's horizontal lines, each with its value at the left: from `left`
 * across to `width`, at the heights `y` gives.
 */
export function ChartGrid({
  ticks,
  left,
  width,
  y,
}: {
  ticks: number[]
  left: number
  width: number
  y: (value: number) => number
}) {
  return ticks.map((tick) => (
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
  ))
}
