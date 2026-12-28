// Which meal of the day a meal was: kept in the records by these names, so
// they are not changed. Read by the web app and by the API, which takes
// them from an assistant (apps/api/src/inbox).

/** In the order of a day. */
export const mealKinds = [
  'breakfast',
  'lunch',
  'snack',
  'dinner',
  'lateNight',
] as const

export type MealKind = (typeof mealKinds)[number]
