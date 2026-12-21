import { Button } from '#/components/ui/button'
import type { FoodKind } from './food-record'

import { textOf } from '#/lib/text/text'
import mealsText from '#/text/meals.gen'

const say = textOf(mealsText)
/** 食事記録 or 自炊記録: which records the page shows. */
export function FoodKindChoice({
  kind,
  disabled,
  onChoose,
}: {
  kind: FoodKind
  disabled: boolean
  onChoose: (kind: FoodKind) => void
}) {
  return (
    <div
      className="mt-6 flex flex-wrap gap-2"
      role="group"
      aria-label={say('food-kind-choice.aria-label')}
    >
      {(['meals', 'cooking'] as const).map((value) => (
        <Button
          key={value}
          variant={kind === value ? 'default' : 'outline'}
          aria-pressed={kind === value}
          disabled={disabled}
          onClick={() => onChoose(value)}
        >
          {value === 'meals'
            ? say('food-kind-choice.button')
            : say('food-kind-choice.button-2')}
        </Button>
      ))}
    </div>
  )
}
