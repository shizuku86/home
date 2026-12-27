import { z } from '@hono/zod-openapi'

// A food or drink as an assistant puts it in the inbox: the same fields as
// a いつもの food of the web app (apps/web/src/lib/food/food-items.ts and
// nutrients.ts), kept to the same limits. Amounts are rounded to what the
// web app keeps, so an assistant's 50.004 g is not refused.

/** The nutrients, by the web app's names (nutrients.ts), with their units. */
export const nutrientUnits = {
  energy: 'kcal',
  protein: 'g',
  fat: 'g',
  carbohydrate: 'g',
  salt: 'g',
  sugar: 'g',
  fiber: 'g',
  potassium: 'mg',
  calcium: 'mg',
  iron: 'mg',
  vitaminC: 'mg',
  caffeine: 'mg',
} as const

const rounded = (places: number) => (value: number) =>
  Math.round(value * 10 ** places) / 10 ** places

const nutrient = (key: string, unit: string) =>
  z
    .number()
    .min(0)
    .max(100_000)
    .transform(rounded(3))
    .nullish()
    .openapi({ description: `${key} in ${unit}, for that quantity` })

const nutrients = z
  .object(
    Object.fromEntries(
      Object.entries(nutrientUnits).map(([key, unit]) => [
        key,
        nutrient(key, unit),
      ]),
    ) as Record<keyof typeof nutrientUnits, ReturnType<typeof nutrient>>,
  )
  .strict()
  .openapi({
    description:
      'What that quantity has in it, as on the nutrition label. Leave out what is not known (it is not 0).',
  })

export const foodFields = z
  .object({
    name: z
      .string()
      .trim()
      .min(1)
      .max(100)
      .openapi({ description: 'The food or drink, as the user calls it' }),
    quantity: z
      .number()
      .gt(0)
      .max(100_000)
      .transform(rounded(2))
      .refine((value) => value > 0)
      .openapi({
        description:
          'How much is usually eaten, in unit (50 for 50 g, 1 for 1 pack). Of a drink: how many of it (usually 1).',
      }),
    unit: z
      .string()
      .trim()
      .max(10)
      .default('')
      .openapi({ description: 'Such as g, ml, 個, 本, 杯; may be empty' }),
    price: z
      .number()
      .min(0)
      .max(100_000_000)
      .transform(Math.round)
      .nullish()
      .openapi({ description: 'What that quantity costs, in yen' }),
    ml: z
      .number()
      .gt(0)
      .max(100_000)
      .transform(rounded(2))
      .refine((value) => value > 0)
      .optional()
      .openapi({
        description: 'Only for a drink: how much one of it is, in ml',
      }),
    nutrients: nutrients.optional(),
  })
  .strict()
  .openapi('InboxFood')

export type FoodFields = z.output<typeof foodFields>
