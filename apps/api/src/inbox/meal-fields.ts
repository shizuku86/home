import { z } from '@hono/zod-openapi'
import { dayInJapan } from '../day-in-japan'
import { foodFields } from './food-fields'

// A meal as an assistant puts it in the inbox: what was eaten and when.
// The user's device fills in what it knows of a food of the same name
// among their usual foods (apps/web/src/lib/food/inbox-meal.ts), which the
// assistant cannot read; so an amount not said is left out, not guessed.

/** How many days back a meal may be: further is a year mistaken. */
const DAYS_BACK = 60

const mealFood = foodFields
  .extend({
    quantity: foodFields.shape.quantity.optional().openapi({
      description:
        'How much was eaten, in unit (150 for 150 g); of a drink, how many. Leave out when not said: the usual amount is used.',
    }),
    unit: z.string().trim().max(10).optional().openapi({
      description: 'Such as g, 個, 杯; leave out when not said',
    }),
  })
  .openapi('InboxMealFood')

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
      .openapi({ description: 'Each food and drink of the meal' }),
    daysAgo: z.number().int().min(0).max(DAYS_BACK).optional().openapi({
      description:
        '0 for today, 1 for yesterday. Leave it and date out for today.',
    }),
    date: z.string().refine(isDay, 'Not a day: YYYY-MM-DD').optional().openapi({
      description:
        'Only when the user names a date: YYYY-MM-DD. Not together with daysAgo.',
    }),
    note: z.string().trim().max(1000).optional().openapi({
      description:
        'Which meal it was (朝食, 昼食, 夕食, 間食) and anything else said of it',
    }),
    price: foodFields.shape.price.openapi({
      description:
        'What the whole meal cost, in yen, only when the user says it',
    }),
  })
  .strict()
  .superRefine((meal, context) => {
    const wrong = (path: string, message: string) =>
      context.addIssue({ code: 'custom', path: [path], message })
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
  .openapi('InboxMeal')

/** The day a meal was eaten: the one named, or so many days ago in Japan. */
export const dayOf = (
  meal: Pick<z.output<typeof mealFields>, 'date' | 'daysAgo'>,
  now: number,
) => meal.date ?? dayInJapan(now - (meal.daysAgo ?? 0) * 86_400_000)
