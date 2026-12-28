import { useMemo, useState } from 'react'

import { useSpaceRecords } from '#/components/records/use-space-records'
import { dayLabel } from '#/components/sleep-analysis/day-label'
import { isDay, today } from '#/lib/calendar/calendar-days'
import { foodRoute } from '#/lib/food'
import { dailyNutrients, isPartial } from '#/lib/food/daily-nutrients'
import type { DayNutrients } from '#/lib/food/daily-nutrients'
import type { Nutrient } from '#/lib/food/nutrients'
import type { SealedFood } from '#/lib/sealed-food'
import { cn } from '#/lib/utils'
import { NewChoice } from '../../new-choice'
import { newFieldLook } from '../../new-field-look'
import { movedText } from './moved-text'
import { labelLook } from './number-field'
import { NutrientList, nutrientSections } from './nutrient-list'
import { NutrientsChart, dayAmountText } from './nutrients-chart'

import { textOf } from '#/lib/text/text'
import newLifeRecordsText from '#/text/new-life-records.gen'

const say = textOf(newLifeRecordsText)

const pick = (engine: SealedFood) => engine

/** The meals, once what came from ChatGPT is among them. */
async function load(food: SealedFood) {
  const moved = await food.moveInbox().catch(() => undefined)
  return { meals: await food.meals(), moved }
}

type Period = '7' | '30'
type Shown = 'chart' | 'table'

/**
 * 栄養素 (docs/meals-api.md): all that is known of what was eaten on a
 * day, added up, and one nutrient over the 7 or 30 days up to it, as bars
 * or as a table.
 */
export function NutritionPage() {
  const { data, error } = useSpaceRecords({ route: foodRoute, pick, load })
  const [picked, setPicked] = useState(today)
  // The field emptied, or a day to come: today.
  const day = isDay(picked) && picked <= today() ? picked : today()
  const [period, setPeriod] = useState<Period>('7')
  const [nutrient, setNutrient] = useState<Nutrient>('energy')
  const [shown, setShown] = useState<Shown>('chart')
  const days = useMemo(
    () => data && dailyNutrients(data.meals, day, Number(period)),
    [data, day, period],
  )
  const moved = data?.moved && movedText(data.moved)
  if (!days)
    return (
      <p
        role={error ? 'alert' : 'status'}
        className={cn(
          'px-4 py-6 text-n-sm',
          error ? 'text-n-danger' : 'text-n-muted',
        )}
      >
        {error || say('meals.loading')}
      </p>
    )
  const known = days.some((one) => one.total[nutrient] !== undefined)
  return (
    <div>
      <div className="border-b border-n-line px-4 py-3">
        <p className="text-n-sm text-n-muted">{say('nutrition.lead')}</p>
        {moved && (
          <p role="status" className="mt-1 text-n-sm text-n-muted">
            {moved}
          </p>
        )}
        <label className={cn(labelLook, 'mt-3 w-fit')}>
          {say('nutrition.day')}
          <input
            type="date"
            max={today()}
            className={cn(newFieldLook, 'h-10 w-44 text-n-sm')}
            value={picked}
            onChange={(event) => setPicked(event.target.value)}
          />
        </label>
      </div>
      <DayTotal day={days[days.length - 1]} />
      <section aria-label={say('nutrition.trend')} className="px-4 py-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-n-lg font-bold">{say('nutrition.trend')}</h2>
          <NewChoice<Period>
            legend={say('nutrition.period')}
            legendHidden
            options={[
              { value: '7', label: say('nutrition.period-7') },
              { value: '30', label: say('nutrition.period-30') },
            ]}
            value={period}
            onChange={setPeriod}
          />
        </div>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
          <label className={labelLook}>
            {say('nutrition.nutrient')}
            <select
              className={cn(newFieldLook, 'w-60 max-w-full')}
              value={nutrient}
              onChange={(event) => setNutrient(event.target.value as Nutrient)}
            >
              {nutrientSections().map(({ title, keys }) => (
                <optgroup key={title} label={title}>
                  {keys.map((key) => (
                    <option key={key} value={key}>
                      {say(`nutrients.${key}`)}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          <NewChoice<Shown>
            legend={say('nutrition.shown')}
            options={[
              { value: 'chart', label: say('nutrition.shown-chart') },
              { value: 'table', label: say('nutrition.shown-table') },
            ]}
            value={shown}
            onChange={setShown}
          />
        </div>
        {!known ? (
          <p className="mt-4 text-n-sm text-n-muted">
            {say('nutrition.none-in-period')}
          </p>
        ) : shown === 'chart' ? (
          <NutrientsChart days={days} nutrient={nutrient} />
        ) : (
          <NutrientsTable days={days} nutrient={nutrient} />
        )}
      </section>
    </div>
  )
}

/** What the day had in all; of each, whether every food says it. */
function DayTotal({ day }: { day: DayNutrients }) {
  return (
    <section
      aria-label={say('nutrition.day-total')}
      className="border-b border-n-line px-4 py-4"
    >
      <h2 className="text-n-lg font-bold">
        {say('nutrition.day-title', { day: dayLabel(day.day) })}
      </h2>
      {!day.foods ? (
        <p className="mt-2 text-n-sm text-n-muted">
          {say('nutrition.day-none')}
        </p>
      ) : !Object.keys(day.total).length ? (
        <p className="mt-2 text-n-sm text-n-muted">
          {say('nutrition.day-unknown', { foods: day.foods })}
        </p>
      ) : (
        <div className="mt-3 grid gap-5">
          <NutrientList
            total={day.total}
            note={(key) =>
              isPartial(day, key)
                ? say('nutrition.of-foods', {
                    known: day.known[key] ?? 0,
                    foods: day.foods,
                  })
                : ''
            }
          />
          <p className="text-n-xs text-n-muted">
            {say('nutrition.day-note', { foods: day.foods })}
          </p>
        </div>
      )}
    </section>
  )
}

/** The days of the period as a table, the newest first. */
function NutrientsTable({
  days,
  nutrient,
}: {
  days: DayNutrients[]
  nutrient: Nutrient
}) {
  const name = say(`nutrients.${nutrient}`)
  return (
    <div className="mt-3 overflow-hidden rounded-md border border-n-line">
      <table
        aria-label={say('nutrition.chart', { name })}
        className="w-full text-left text-n-sm tabular-nums"
      >
        <thead className="bg-n-surface text-n-xs text-n-muted">
          <tr>
            {[say('nutrition.th-day'), name].map((head) => (
              <th key={head} scope="col" className="px-3 py-2 font-bold">
                {head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[...days].reverse().map((day) => (
            <tr key={day.day} className="border-t border-n-line">
              <th
                scope="row"
                className="px-3 py-2 font-normal whitespace-nowrap"
              >
                {dayLabel(day.day)}
              </th>
              <td className="px-3 py-2">{dayAmountText(day, nutrient)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
