import { useState } from 'react'
import {
  Cookie,
  Moon,
  Sun,
  Sunrise,
  Sunset,
  Trash2,
  Utensils,
} from 'lucide-react'

import type { FoodRecord } from '#/components/meals/food-record'
import { PhotoImage } from '#/components/photos/photo-image'
import { dayLabel } from '#/components/sleep-analysis/day-label'
import { addDays, today } from '#/lib/calendar/calendar-days'
import { foodPhotoUrl } from '#/lib/food'
import { dailyNutrients, isPartial } from '#/lib/food/daily-nutrients'
import type { DayNutrients } from '#/lib/food/daily-nutrients'
import { byDish, mealText, quantityText } from '#/lib/food/food-items'
import type { MealItem } from '#/lib/food/food-items'
import type { FoodView } from '#/lib/food/food-types'
import { inDayOrder, mealKindName } from '#/lib/food/meal-kinds'
import type { MealKind } from '#/lib/food/meal-kinds'
import type { Nutrient } from '#/lib/food/nutrients'
import { cn } from '#/lib/utils'
import { GumTimes } from '../../gum/gum-times'
import { newButtonLook } from '../../new-button-look'
import { MealNutrientsDialog } from './meal-nutrients-dialog'
import { nutrientAmount } from './nutrients-line'

import { textOf } from '#/lib/text/text'
import newLifeRecordsText from '#/text/new-life-records.gen'

const say = textOf(newLifeRecordsText)

const icons: Record<MealKind, typeof Sun> = {
  breakfast: Sunrise,
  lunch: Sun,
  snack: Cookie,
  dinner: Sunset,
  lateNight: Moon,
}

const yen = (value: number) =>
  say('meals.yen', { yen: value.toLocaleString('ja-JP') })

/** 900kcal; 900kcal 以上 when some food does not say it; '' when none does. */
function amountText(day: DayNutrients, key: Nutrient) {
  const amount = day.total[key]
  if (amount === undefined) return ''
  const text = nutrientAmount(key, Math.round(amount * 10) / 10)
  return isPartial(day, key) ? say('meals.at-least', { amount: text }) : text
}

const beside = ['protein', 'fat', 'carbohydrate', 'salt'] as const

/** たんぱく質 20g and so on, each apart from the next; those known. */
function Beside({ day }: { day: DayNutrients }) {
  const known = beside.filter((key) => day.total[key] !== undefined)
  return known.length ? (
    <p className="flex flex-wrap gap-x-4 gap-y-0.5 text-n-xs text-n-muted tabular-nums">
      {known.map((key) => (
        <span key={key} className="whitespace-nowrap">
          {say(`nutrients.${key}`)} {amountText(day, key)}
        </span>
      ))}
    </p>
  ) : null
}

/** 今日 12/28（月）; with its year when that is not this one. */
function dayTitle(day: string) {
  const now = today()
  const label =
    day.slice(0, 4) === now.slice(0, 4)
      ? dayLabel(day)
      : say('meals.day-year', { year: day.slice(0, 4), day: dayLabel(day) })
  if (day === now) return say('meals.day-today', { day: label })
  return day === addDays(now, -1)
    ? say('meals.day-yesterday', { day: label })
    : label
}

/**
 * The meals of the page by day, the newest day first, each day under its
 * date with what it comes to; a day's own meals in the order of the day.
 */
export function MealDays({
  records,
  all,
  busy,
  onEdit,
  onDelete,
}: {
  records: FoodRecord[]
  /** Every meal: a day's sum is whole even when a page ends within it. */
  all: FoodView[]
  busy: boolean
  onEdit: (record: FoodRecord) => void
  onDelete: (record: FoodRecord) => void
}) {
  const days = [...new Set(records.map((record) => record.recordedOn))]
  return (
    <section aria-label={say('meals.list-meals')} className="grid gap-8 p-4">
      {days.map((day) => {
        const [sum] = dailyNutrients(all, day, 1)
        const cost = all.reduce(
          (total, meal) => total + (meal.recordedOn === day ? meal.amount : 0),
          0,
        )
        const energy = amountText(sum, 'energy')
        // The list has the latest made first.
        const meals = inDayOrder(
          records.filter((record) => record.recordedOn === day).reverse(),
        )
        return (
          <section key={day} aria-label={dayTitle(day)}>
            <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <h2 className="text-n-lg font-bold">{dayTitle(day)}</h2>
              <p className="flex gap-3 text-n-sm tabular-nums">
                {energy && <span className="font-bold">{energy}</span>}
                {cost > 0 && <span className="text-n-muted">{yen(cost)}</span>}
              </p>
            </header>
            <Beside day={sum} />
            <ul
              aria-label={say('meals.of-day', { day: dayTitle(day) })}
              className="mt-3 grid gap-3"
            >
              {meals.map((record) => (
                <MealCard
                  key={record.id}
                  record={record}
                  all={all}
                  busy={busy}
                  onEdit={() => onEdit(record)}
                  onDelete={() => onDelete(record)}
                />
              ))}
            </ul>
          </section>
        )
      })}
    </section>
  )
}

/**
 * A line of a meal: a food eaten as it is, a dish with the energy of all
 * in it, or, set in under the dish, one of the foods in it.
 */
function FoodLine({
  day,
  name,
  quantity,
  items,
  look,
}: {
  /** The meal's. */
  day: string
  name: string
  quantity?: string
  items: MealItem[]
  look: 'food' | 'dish' | 'part'
}) {
  const [sum] = dailyNutrients([{ recordedOn: day, items }], day, 1)
  const part = look === 'part'
  return (
    <tr className={cn('align-baseline', part && 'text-n-muted')}>
      <th
        scope={look === 'dish' ? 'rowgroup' : 'row'}
        className={cn(
          'text-left [overflow-wrap:anywhere]',
          part
            ? 'py-0.5 pl-4 text-n-sm font-normal'
            : 'py-1 text-n-body font-normal',
        )}
      >
        {name}
      </th>
      <td className="py-1 pl-3 text-right whitespace-nowrap">{quantity}</td>
      <td className="w-24 py-1 pl-3 text-right whitespace-nowrap text-n-muted">
        {amountText(sum, 'energy') || '—'}
      </td>
    </tr>
  )
}

/** One meal in its frame: which it was, its foods in columns, its photos. */
function MealCard({
  record,
  all,
  busy,
  onEdit,
  onDelete,
}: {
  record: FoodRecord
  all: FoodView[]
  busy: boolean
  onEdit: () => void
  onDelete: () => void
}) {
  const [showing, setShowing] = useState(false)
  const text = mealText(record)
  const items = record.items ?? []
  const [sum] = dailyNutrients([record], record.recordedOn, 1)
  const energy = amountText(sum, 'energy')
  const gum = all.find((meal) => meal.id === record.id && meal.gum)
  const Icon = record.mealKind ? icons[record.mealKind] : Utensils
  return (
    <li
      aria-label={text}
      className="overflow-hidden rounded-xl border border-n-line"
    >
      <div className="flex items-center gap-2 bg-n-surface px-3 py-2">
        <Icon aria-hidden="true" className="size-5 shrink-0 text-n-muted" />
        <h3 className="flex-1 font-bold">
          {record.mealKind ? mealKindName(record.mealKind) : say('meals')}
        </h3>
        <p className="flex items-baseline gap-3 text-n-sm tabular-nums">
          {energy && <span className="font-bold">{energy}</span>}
          {record.amount > 0 && (
            <span className="text-n-muted">{yen(record.amount)}</span>
          )}
        </p>
      </div>
      <div className="grid gap-2 px-3 py-3">
        {items.length > 0 && (
          <table
            aria-label={say('meals.foods-of', { content: text })}
            className="w-full text-n-sm tabular-nums"
          >
            <thead className="sr-only">
              <tr>
                <th scope="col">{say('meals.th-food')}</th>
                <th scope="col">{say('meals.th-quantity')}</th>
                <th scope="col">{say('nutrients.energy')}</th>
              </tr>
            </thead>
            {byDish(items).map((group, index) => (
              <tbody key={index}>
                {group.dish !== undefined && (
                  <FoodLine
                    day={record.recordedOn}
                    name={group.dish}
                    items={group.items}
                    look="dish"
                  />
                )}
                {group.items.map((item, at) => (
                  <FoodLine
                    day={record.recordedOn}
                    key={at}
                    name={item.name}
                    quantity={quantityText(item)}
                    items={[item]}
                    look={group.dish === undefined ? 'food' : 'part'}
                  />
                ))}
              </tbody>
            ))}
          </table>
        )}
        {gum && (
          <GumTimes
            meal={gum}
            meals={all}
            className="text-n-sm text-n-muted tabular-nums"
          />
        )}
        {record.content && (
          <p
            className={
              items.length
                ? 'text-n-sm break-words whitespace-pre-wrap text-n-muted'
                : 'break-words whitespace-pre-wrap'
            }
          >
            {record.content}
          </p>
        )}
        <Beside day={sum} />
        {!!record.photos?.length && (
          <div
            role="group"
            aria-label={say('meals.photos', { content: text })}
            className="flex gap-2 overflow-x-auto"
          >
            {record.photos.map((photo, index) => (
              <PhotoImage
                key={photo.id}
                url={photo.url}
                open={foodPhotoUrl}
                alt={say('meals.photo', { content: text, index: index + 1 })}
                blank="bg-n-surface"
                className="size-24 shrink-0 rounded-lg border border-n-line object-cover"
              />
            ))}
          </div>
        )}
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-haspopup="dialog"
            aria-label={say('meals.edit-of', { content: text })}
            disabled={busy}
            className={newButtonLook('secondary', 'h-8 px-3 text-n-xs')}
            onClick={onEdit}
          >
            {say('meals.edit')}
          </button>
          {Object.keys(sum.total).length > 0 && (
            <button
              type="button"
              aria-haspopup="dialog"
              aria-label={say('meals.nutrients-of', { content: text })}
              className={newButtonLook('secondary', 'h-8 px-3 text-n-xs')}
              onClick={() => setShowing(true)}
            >
              {say('meals.nutrients')}
            </button>
          )}
          <button
            type="button"
            aria-haspopup="dialog"
            aria-label={say('meals.delete-of', { content: text })}
            title={say('meals.delete')}
            disabled={busy}
            className="-mr-1 ml-auto inline-flex size-8 shrink-0 items-center justify-center rounded-full text-n-muted hover:bg-n-surface hover:text-n-danger focus-visible:outline-2 focus-visible:outline-n-accent disabled:opacity-50"
            onClick={onDelete}
          >
            <Trash2 aria-hidden="true" className="size-4" />
          </button>
        </div>
      </div>
      {showing && (
        <MealNutrientsDialog meal={record} onClose={() => setShowing(false)} />
      )}
    </li>
  )
}
