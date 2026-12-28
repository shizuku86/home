import { useState } from 'react'

import { useShownWidth } from '#/components/charts/use-shown-width'
import { dayLabel } from '#/components/sleep-analysis/day-label'
import { isPartial, scaleOf } from '#/lib/food/daily-nutrients'
import type { DayNutrients } from '#/lib/food/daily-nutrients'
import { nutrientUnits } from '#/lib/food/nutrients'
import type { Nutrient } from '#/lib/food/nutrients'
import { cn } from '#/lib/utils'
import { nutrientAmount } from './nutrients-line'

import { textOf } from '#/lib/text/text'
import newLifeRecordsText from '#/text/new-life-records.gen'

const say = textOf(newLifeRecordsText)

const height = 200
const top = 12
const bottom = 22

/** 1,930kcal, that some foods do not say it, or that there is no record. */
export function dayAmountText(day: DayNutrients, key: Nutrient) {
  if (!day.foods) return say('nutrition.no-record')
  const amount = day.total[key]
  if (amount === undefined) return say('nutrition.unknown')
  return isPartial(day, key)
    ? say('nutrition.partial', {
        amount: nutrientAmount(key, amount),
        known: day.known[key] ?? 0,
        foods: day.foods,
      })
    : nutrientAmount(key, amount)
}

/** The mean over the days on which every food says it. */
export function averageOf(days: DayNutrients[], key: Nutrient) {
  const whole = days.filter((day) => day.foods && !isPartial(day, key))
  return whole.length
    ? whole.reduce((sum, day) => sum + (day.total[key] ?? 0), 0) / whole.length
    : undefined
}

/** A bar whose top corners are rounded. */
function barPath(x: number, width: number, base: number, barTop: number) {
  const r = Math.min(4, width / 2, base - barTop)
  return `M${x},${base} V${barTop + r} Q${x},${barTop} ${x + r},${barTop} H${x + width - r} Q${x + width},${barTop} ${x + width},${barTop + r} V${base} Z`
}

/**
 * One nutrient, a bar per day; only outlined, its inside pale, when some
 * food of the day does not say it, as the day had more than that. The mean
 * of the whole days is a dashed line. A day pointed at, focused or pressed
 * is said above.
 */
export function NutrientsChart({
  days,
  nutrient,
}: {
  days: DayNutrients[]
  nutrient: Nutrient
}) {
  const [active, setActive] = useState<string>()
  const [box, width] = useShownWidth(560)
  const name = say(`nutrients.${nutrient}`)
  const average = averageOf(days, nutrient)
  const { max, ticks } = scaleOf(
    Math.max(...days.map((day) => day.total[nutrient] ?? 0)),
  )
  const tickText = (tick: number) =>
    tick.toLocaleString('ja-JP', { maximumFractionDigits: 4 })
  const left = 10 + 7 * Math.max(...ticks.map((tick) => tickText(tick).length))
  const plot = height - top - bottom
  const base = top + plot
  const step = (width - left) / days.length
  const barWidth = Math.max(3, Math.min(32, step - 3))
  const y = (amount: number) => base - (amount / max) * plot
  const labelEvery = Math.max(1, Math.ceil(32 / step))
  const shown = days.find((day) => day.day === active)
  const partial = days.some(
    (day) => day.total[nutrient] !== undefined && isPartial(day, nutrient),
  )
  return (
    <figure className="mt-3">
      <figcaption className="flex min-h-5 flex-wrap items-baseline justify-between gap-2 text-n-sm">
        <span className="font-bold">
          {say('foods.nutrient-label', { name, unit: nutrientUnits[nutrient] })}
        </span>
        <span aria-live="polite" className="text-n-muted">
          {shown
            ? `${dayLabel(shown.day)} ${dayAmountText(shown, nutrient)}`
            : average === undefined
              ? ''
              : say('nutrition.average', {
                  amount: nutrientAmount(
                    nutrient,
                    Math.round(average * 10) / 10,
                  ),
                })}
        </span>
      </figcaption>
      <svg
        ref={box}
        role="group"
        aria-label={say('nutrition.chart', { name })}
        className="mt-2 w-full overflow-visible"
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        onMouseLeave={() => setActive(undefined)}
      >
        {ticks.map((tick) => (
          <g key={tick} aria-hidden="true">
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
              {tickText(tick)}
            </text>
          </g>
        ))}
        {days.map((day, index) => {
          const x = left + index * step + (step - barWidth) / 2
          const barTop = y(day.total[nutrient] ?? 0)
          const on = active === day.day
          const whole = !isPartial(day, nutrient)
          return (
            <g
              key={day.day}
              role="img"
              aria-label={`${dayLabel(day.day)} ${dayAmountText(day, nutrient)}`}
              tabIndex={0}
              className="cursor-pointer outline-none"
              onBlur={() => setActive(undefined)}
              onFocus={() => setActive(day.day)}
              onMouseEnter={() => setActive(day.day)}
              onClick={() => setActive(day.day)}
            >
              {/* A target the whole height of the day, wider than the bar. */}
              <rect
                fill="transparent"
                height={plot}
                width={step}
                x={left + index * step}
                y={top}
              />
              {base - barTop > 0 && (
                <path
                  className={cn(
                    'fill-n-accent',
                    !whole && 'stroke-n-accent',
                    whole && !on && 'opacity-80',
                  )}
                  fillOpacity={whole ? 1 : 0.15}
                  strokeWidth={whole ? 0 : 1.5}
                  d={barPath(x, barWidth, base, barTop)}
                />
              )}
              {on && (
                <rect
                  className="fill-none stroke-n-ink"
                  height={plot}
                  rx={4}
                  strokeWidth={1.5}
                  width={step - 1}
                  x={left + index * step + 0.5}
                  y={top}
                />
              )}
              {(days.length - 1 - index) % labelEvery === 0 && (
                <text
                  className="fill-n-muted text-[11px]"
                  textAnchor="middle"
                  x={left + index * step + step / 2}
                  y={height - 6}
                >
                  {Number(day.day.slice(8))}
                </text>
              )}
            </g>
          )
        })}
        {average !== undefined && (
          <line
            aria-hidden="true"
            className="pointer-events-none stroke-n-muted"
            strokeDasharray="4 4"
            strokeWidth={1.5}
            x1={left}
            x2={width}
            y1={y(average)}
            y2={y(average)}
          />
        )}
      </svg>
      {partial && (
        <p className="mt-1 flex items-center gap-2 text-n-xs text-n-muted">
          <span
            aria-hidden="true"
            className="size-3 shrink-0 rounded-[3px] border-[1.5px] border-n-accent bg-n-accent/15"
          />
          {say('nutrition.partial-key')}
        </p>
      )}
      <p className="mt-1 text-n-xs text-n-muted">{say('nutrition.hint')}</p>
    </figure>
  )
}
