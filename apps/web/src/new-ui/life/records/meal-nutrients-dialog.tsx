import {
  byDish,
  mealNutrients,
  mealText,
  quantityText,
} from '#/lib/food/food-items'
import type { MealItem } from '#/lib/food/food-items'
import { NewDialog } from '../../new-dialog'
import { NutrientList } from './nutrient-list'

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
  return (
    <NewDialog
      title={say('meals.nutrients')}
      description={mealText(meal)}
      onClose={onClose}
    >
      <div className="grid gap-5">
        <NutrientList total={mealNutrients(items)} />
        <section aria-label={say('meals.nutrients-sources')}>
          <h3 className="text-n-xs font-bold text-n-muted">
            {say('meals.nutrients-sources')}
          </h3>
          <ul className="mt-1 grid gap-1 text-n-sm">
            {byDish(items)
              .flatMap((group) => group.items)
              .map((item, index) => (
                <li key={index}>
                  <span className="font-bold">
                    {item.dish === undefined
                      ? item.name
                      : say('meals.dish-part', {
                          dish: item.dish,
                          name: item.name,
                        })}{' '}
                    {quantityText(item)}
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
