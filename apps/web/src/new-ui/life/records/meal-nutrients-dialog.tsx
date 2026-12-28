import { mealNutrients, mealText, quantityText } from '#/lib/food/food-items'
import type { MealItem } from '#/lib/food/food-items'
import {
  basicNutrients,
  nutrientGroups,
  nutrientsIn,
} from '#/lib/food/nutrients'
import type { Nutrient } from '#/lib/food/nutrients'
import { NewDialog } from '../../new-dialog'
import { nutrientAmount } from './nutrients-line'

import { textOf } from '#/lib/text/text'
import newLifeRecordsText from '#/text/new-life-records.gen'

const say = textOf(newLifeRecordsText)

/**
 * 栄養素 of one meal: all that is known, added up over its foods and in
 * groups, then where each food's are from, or that they are not known.
 */
export function MealNutrientsDialog({
  meal,
  onClose,
}: {
  meal: { content: string; items?: MealItem[] }
  onClose: () => void
}) {
  const items = meal.items ?? []
  const total = mealNutrients(items)
  const groups: { title: string; keys: Nutrient[] }[] = [
    { title: say('meals.nutrients-basic'), keys: basicNutrients },
    ...nutrientGroups.map((group) => ({
      title: say(`nutrient-groups.${group}`),
      keys: nutrientsIn(group),
    })),
  ]
  return (
    <NewDialog
      title={say('meals.nutrients')}
      description={mealText(meal)}
      onClose={onClose}
    >
      <div className="grid gap-5">
        {groups.map(({ title, keys }) => {
          const known = keys.filter((key) => total[key] !== undefined)
          return known.length ? (
            <section key={title} aria-label={title}>
              <h3 className="text-n-xs font-bold text-n-muted">{title}</h3>
              <dl className="mt-1 grid gap-x-6 text-n-sm sm:grid-cols-2">
                {known.map((key) => (
                  <div
                    key={key}
                    className="flex justify-between gap-3 border-b border-n-line py-1"
                  >
                    <dt>{say(`nutrients.${key}`)}</dt>
                    <dd className="tabular-nums">
                      {nutrientAmount(key, total[key] ?? 0)}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ) : null
        })}
        <section aria-label={say('meals.nutrients-sources')}>
          <h3 className="text-n-xs font-bold text-n-muted">
            {say('meals.nutrients-sources')}
          </h3>
          <ul className="mt-1 grid gap-1 text-n-sm">
            {items.map((item, index) => (
              <li key={index}>
                <span className="font-bold">
                  {item.name} {quantityText(item)}
                </span>{' '}
                <span className="break-words text-n-muted">
                  {!item.nutrients
                    ? say('meals.nutrients-unknown')
                    : item.nutrientSource || say('meals.nutrients-no-source')}
                </span>
              </li>
            ))}
          </ul>
        </section>
        <p className="text-n-xs text-n-muted">{say('meals.nutrients-note')}</p>
      </div>
    </NewDialog>
  )
}
