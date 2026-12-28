import { z } from '@hono/zod-openapi'
import { nutrientUnits } from '../../../shared/nutrient-units'

// A food or drink as an assistant puts it in the inbox: the same fields as
// a いつもの food of the web app (apps/web/src/lib/food/food-items.ts), kept
// to the same limits, with the same nutrients (apps/shared/nutrient-units.ts).
// Amounts are rounded to what the web app keeps, so an assistant's 50.004 g
// is not refused.

const rounded = (places: number) => (value: number) =>
  Math.round(value * 10 ** places) / 10 ** places

const nutrient = (key: string, unit: string) =>
  z
    .number()
    .min(0)
    .max(100_000)
    .transform(rounded(3))
    .nullish()
    .describe(`${key} in ${unit}, for that quantity`)

export const nutrients = z
  .object(
    Object.fromEntries(
      Object.entries(nutrientUnits).map(([key, unit]) => [
        key,
        nutrient(key, unit),
      ]),
    ) as Record<keyof typeof nutrientUnits, ReturnType<typeof nutrient>>,
  )
  .strict()
  .describe(
    'What that quantity has in it, as on the nutrition label. Leave out what is not known (it is not 0).',
  )

export const foodFields = z
  .object({
    name: z
      .string()
      .trim()
      .min(1)
      .max(100)
      .describe('The food or drink, as the user calls it'),
    quantity: z
      .number()
      .gt(0)
      .max(100_000)
      .transform(rounded(2))
      .refine((value) => value > 0)
      .describe(
        'How much is usually eaten, in unit (50 for 50 g, 1 for 1 pack). Of a drink: how many of it (usually 1).',
      ),
    unit: z
      .string()
      .trim()
      .max(10)
      .default('')
      .describe('Such as g, ml, 個, 本, 杯; may be empty'),
    price: z
      .number()
      .min(0)
      .max(100_000_000)
      .transform(Math.round)
      .nullish()
      .describe('What that quantity costs, in yen'),
    ml: z
      .number()
      .gt(0)
      .max(100_000)
      .transform(rounded(2))
      .refine((value) => value > 0)
      .optional()
      .describe('Only for a drink: how much one of it is, in ml'),
    nutrients: nutrients.optional(),
    nutrientSource: z
      .string()
      .trim()
      .max(200)
      .optional()
      .describe(
        'Where the nutrients are from, in the language of the user: the name of the page, table or label, not its URL',
      ),
  })
  .strict()

export type FoodFields = z.output<typeof foodFields>
