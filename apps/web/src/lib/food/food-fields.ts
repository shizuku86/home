import { isDate, isInt, textOf } from '../sealed-records/request-values'
import { mealItemsOf } from './food-items'
import type { StoredFood } from './food-types'
import { isMealKind } from './meal-kinds'

/** The fields a request sets. */
export type Fields = Pick<
  StoredFood,
  | 'content'
  | 'amount'
  | 'recordedOn'
  | 'recipe'
  | 'timesEaten'
  | 'items'
  | 'mealKind'
>

/**
 * The fields of a request body, as the API's schemas take them: unknown
 * keys are dropped; `partial` allows any of them to be left out.
 */
export function fieldsOf(
  cooking: boolean,
  body: Record<string, unknown>,
  partial: boolean,
): Partial<Fields> | undefined {
  const out: Partial<Fields> = {}
  const rules: [keyof Fields, (value: unknown) => unknown][] = [
    // Empty only beside いつもの foods (`eatenSomething`).
    ['content', (v) => textOf(v, 0, 5000)],
    ['amount', (v) => (isInt(v, 0, 100_000_000) ? v : undefined)],
    ['recordedOn', (v) => (isDate(v) ? v : undefined)],
    ...(cooking
      ? ([
          ['recipe', (v: unknown) => textOf(v, 1, 20000)],
          ['timesEaten', (v: unknown) => (isInt(v, 0, 100000) ? v : undefined)],
        ] as [keyof Fields, (value: unknown) => unknown][])
      : []),
  ]
  // A meal's foods may be left out, always; an empty list is none.
  if (!cooking && body.items !== undefined) {
    const items = mealItemsOf(body.items)
    if (!items) return undefined
    out.items = items
  }
  // Left out of the meals recorded before there was one.
  if (!cooking && body.mealKind !== undefined) {
    if (!isMealKind(body.mealKind)) return undefined
    out.mealKind = body.mealKind
  }
  for (const [key, rule] of rules) {
    if (!(key in body) || body[key] === undefined) {
      if (partial) continue
      return undefined
    }
    const value = rule(body[key])
    if (value === undefined) return undefined
    ;(out as Record<string, unknown>)[key] = value
  }
  return out
}

/** Whether a record says what was eaten: words, or いつもの foods. */
export const eatenSomething = (record: Partial<Fields>) =>
  !!record.content?.trim() || !!record.items?.length
