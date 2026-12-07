export const MEAL_KIND = 4
export const COOKING_KIND = 5
export type FoodKind = 'meals' | 'cooking'
export type FoodKindCode = typeof MEAL_KIND | typeof COOKING_KIND

/** The item kind a page's records are stored as. */
export const codeOf = (kind: FoodKind): FoodKindCode =>
  kind === 'meals' ? MEAL_KIND : COOKING_KIND
