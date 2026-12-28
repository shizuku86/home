import { mealKindName, mealKinds } from '#/lib/food/meal-kinds'
import type { MealKind } from '#/lib/food/meal-kinds'
import { NewChoice } from '../../new-choice'

import { textOf } from '#/lib/text/text'
import newLifeRecordsText from '#/text/new-life-records.gen'

const say = textOf(newLifeRecordsText)

/** 朝食・昼食・間食・夕食・夜食: which meal it was; none until one is chosen. */
export function MealKindChoice({
  value,
  onChange,
  required,
  disabled,
}: {
  value: MealKind | undefined
  onChange: (kind: MealKind) => void
  /** Said beside it: a new meal is not saved without one. */
  required?: boolean
  disabled?: boolean
}) {
  return (
    <div className="grid gap-1">
      <span aria-hidden="true" className="text-n-xs font-bold text-n-muted">
        {required ? say('meals.which-required') : say('meals.which')}
      </span>
      <NewChoice<MealKind | ''>
        legend={required ? say('meals.which-required') : say('meals.which')}
        legendHidden
        fill
        className="max-w-96"
        disabled={disabled}
        options={mealKinds.map((kind) => ({
          value: kind,
          label: mealKindName(kind),
        }))}
        value={value ?? ''}
        onChange={(kind) => kind && onChange(kind)}
      />
    </div>
  )
}
