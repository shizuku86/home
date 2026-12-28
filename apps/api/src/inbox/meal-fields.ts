import { z } from '@hono/zod-openapi'
import { dayInJapan } from '../day-in-japan'
import { mealKinds } from '../../../shared/meal-kinds'
import { foodFields } from './food-fields'

// A meal as an assistant puts it in the inbox: what was eaten and when.
// The user's device fills in what it knows of a food of the same name
// among their usual foods (apps/web/src/lib/food/inbox-meal.ts), which the
// assistant cannot read; so an amount it took itself is marked as such, and
// gives way to the usual one.

/** How many days back a meal may be: further is a year mistaken. */
const DAYS_BACK = 60

const mealFood = foodFields.extend({
  quantity: foodFields.shape.quantity
    .optional()
    .describe(
      'How much was eaten, in unit (150 for 150 g); of a drink, how many. The nutrients are for this much, so it is needed with them.',
    ),
  unit: z.string().trim().max(10).optional().describe('Such as g, 個, 杯'),
  quantityAssumed: z
    .boolean()
    .optional()
    .describe(
      'true when the user did not say how much and you took a typical amount: the amount they registered for this food, if any, is then used',
    ),
  nutrientsFromLabel: z
    .boolean()
    .optional()
    .describe(
      'true only when the nutrients are from a label the user showed or numbers they gave: they then go before those registered',
    ),
})

const isDay = (value: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !Number.isNaN(Date.parse(value)) &&
  new Date(value).toISOString().startsWith(value)

export const mealFields = z
  .object({
    foods: z
      .array(mealFood)
      .max(30)
      .default([])
      .describe('Each food and drink of the meal'),
    daysAgo: z
      .number()
      .int()
      .min(0)
      .max(DAYS_BACK)
      .optional()
      .describe(
        '0 for today, 1 for yesterday. Leave it and date out for today.',
      ),
    date: z
      .string()
      .refine(isDay, 'Not a day: YYYY-MM-DD')
      .optional()
      .describe(
        'Only when the user names a date: YYYY-MM-DD. Not together with daysAgo.',
      ),
    note: z
      .string()
      .trim()
      .max(1000)
      .optional()
      .describe(
        'Anything else said of it: where, with whom, how it was. Not which meal it was',
      ),
    mealKind: z
      .enum(mealKinds, {
        error: `Say which meal it was (${mealKinds.join(', ')}): ask the user if they did not say`,
      })
      .describe(
        'Which meal it was (朝食 breakfast, 昼食 lunch, 間食 snack, 夕食 dinner, 夜食 lateNight): as the user says. Never guess it, not from the time or the foods either: when they did not say, ask them before recording.',
      ),
    price: foodFields.shape.price.describe(
      'What the whole meal cost, in yen, only when the user says it',
    ),
  })
  .strict()
  .superRefine((meal, context) => {
    const wrong = (path: string, message: string) =>
      context.addIssue({ code: 'custom', path: [path], message })
    meal.foods.forEach((food, index) => {
      if (food.nutrients && food.quantity === undefined)
        context.addIssue({
          code: 'custom',
          path: ['foods', index, 'quantity'],
          message: 'Say how much the nutrients are for',
        })
    })
    if (!meal.foods.length && !meal.note)
      wrong('foods', 'Say what was eaten: a food, or a note')
    if (meal.date === undefined) return
    if (meal.daysAgo !== undefined)
      wrong('date', 'Give date or daysAgo, not both')
    const now = Date.now()
    const today = dayInJapan(now)
    // An assistant may not know the day, or mistake the year: told today,
    // it puts it right.
    if (
      meal.date > today ||
      meal.date < dayInJapan(now - DAYS_BACK * 86_400_000)
    )
      wrong(
        'date',
        `Must be within the last ${DAYS_BACK} days: today is ${today}`,
      )
  })

/** The day a meal was eaten: the one named, or so many days ago in Japan. */
export const dayOf = (
  meal: Pick<z.output<typeof mealFields>, 'date' | 'daysAgo'>,
  now: number,
) => meal.date ?? dayInJapan(now - (meal.daysAgo ?? 0) * 86_400_000)
