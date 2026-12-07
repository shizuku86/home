import { Button } from '#/components/ui/button'
import type { FoodKind } from './food-record'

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
      aria-label="記録の種類"
    >
      {(['meals', 'cooking'] as const).map((value) => (
        <Button
          key={value}
          variant={kind === value ? 'default' : 'outline'}
          aria-pressed={kind === value}
          disabled={disabled}
          onClick={() => onChoose(value)}
        >
          {value === 'meals' ? '食事記録' : '自炊記録'}
        </Button>
      ))}
    </div>
  )
}
