import { mealKinds } from '../../../../shared/meal-kinds'
import type { MealKind } from '../../../../shared/meal-kinds'
import { textOf } from '../text/text'
import mealsText from '../../text/meals.gen'

const say = textOf(mealsText)

export { mealKinds }
export type { MealKind }

// 朝食・昼食・間食・夕食・夜食 (docs/meals-api.md): which meal of the day a
// meal was. It may be left out, as in every meal recorded before.

export const isMealKind = (value: unknown): value is MealKind =>
  mealKinds.includes(value as MealKind)

export const mealKindName = (kind: MealKind) => say(`meal-kind.${kind}`)

/** The meal usually had at this time of day. */
export function mealKindAt(at: Date): MealKind {
  const hour = at.getHours()
  if (hour < 4) return 'lateNight'
  if (hour < 10) return 'breakfast'
  if (hour < 15) return 'lunch'
  if (hour < 17) return 'snack'
  return hour < 22 ? 'dinner' : 'lateNight'
}

/** The meals of one day in its order; those of no kind last. */
export const inDayOrder = <T extends { mealKind?: MealKind }>(meals: T[]) => {
  const place = ({ mealKind }: T) =>
    mealKind ? mealKinds.indexOf(mealKind) : mealKinds.length
  return [...meals].sort((a, b) => place(a) - place(b))
}

/**
 * A meal whose kind was written as a line of its words alone, as ChatGPT
 * did before there was a place for it: the kind taken out of them.
 */
export function kindFromWords(content: string): {
  content: string
  mealKind?: MealKind
} {
  const lines = content.split('\n')
  for (const kind of mealKinds) {
    const at = lines.findIndex((line) => line.trim() === mealKindName(kind))
    if (at >= 0)
      return {
        content: lines.filter((_, index) => index !== at).join('\n'),
        mealKind: kind,
      }
  }
  return { content }
}
