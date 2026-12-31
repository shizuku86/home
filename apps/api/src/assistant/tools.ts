import { z } from '@hono/zod-openapi'
import type { CallToolResult, Tool } from '@modelcontextprotocol/server'

import { foodFields, nutrients } from '../inbox/food-fields'
import {
  allFoods,
  dayOf,
  ingredientNutrients,
  mealFields,
} from '../inbox/meal-fields'
import { putIn } from '../inbox/put-in'
import { nutrientUnits } from '../../../shared/nutrient-units'
import { scope } from './clients'

// What ChatGPT can do once connected: two tools, both only putting in.

/** The first 512 characters must stand alone for ChatGPT. */
export const instructions = `Records what the user eats in their own app, home. Write-only: nothing can be read back.
- They ate or drank something ("I had this for lunch", "record this"): record_meal, once per meal with all its foods and dishes. mealKind is required: if they did not say which meal it was, ask; never guess.
- They want something kept to choose again ("register this"): add_usual_food, one food at a time.
Not clear which: ask first. Never send the same meal twice.

Before either tool, search the web for the nutrients of every food, each time; do not rely on memory:
- A product or a shop's dish: the maker's or shop's own page. Otherwise, and for what that page does not give: 日本食品標準成分表 (the MEXT food composition database), or a like public table.
- A dish made of several foods: in dishes, each ingredient with its own amount and nutrients, as much as the user ate. What is in it was not said: take its usual ingredients. But a product or a shop's dish whose maker gives the nutrients of the whole is one food, in foods. Never send the same thing in both.
- A label in the user's photo comes first; search for the rest.
- Send every nutrient the sources give, not only the five of a label: fats, vitamins, minerals, amino acids and so on.
- Scale them to the quantity sent; sources often say per 100 g.
- What no source gives is left out: it is not 0. Never make a number up. If you cannot search, tell the user and ask whether to record without nutrients.
- Name the sources in nutrientSource.
Use the user's own names for foods, in their language: what they registered under the same name is filled in by home, and goes before what you searched.
How much was not said: take a typical amount and set quantityAssumed.
Prices only as the user says them.
A drink has ml for one of it and quantity for how many, with no unit.
Afterwards say briefly what was recorded, for which day and from which sources, and that it appears when they next open home.`

/** A JSON Schema of what a tool takes, the 170 nutrients said shortly. */
const schemaOf = (schema: z.ZodType) =>
  z.toJSONSchema(schema, {
    io: 'input',
    override: ({ zodSchema, jsonSchema }) => {
      const listed = (zodSchema as unknown) === nutrients
      if (!listed && (zodSchema as unknown) !== ingredientNutrients) return
      for (const key of Object.keys(jsonSchema))
        delete (jsonSchema as Record<string, unknown>)[key]
      Object.assign(jsonSchema, {
        type: 'object',
        additionalProperties: { type: 'number', minimum: 0 },
        description: !listed
          ? 'As the nutrients of foods: the same names and units'
          : `What that quantity has in it, as many as the sources give. Leave out what is not known (it is not 0). The names, with their units: ${Object.entries(
              nutrientUnits,
            )
              .map(([key, unit]) => `${key} ${unit}`)
              .join(', ')}`,
      })
    },
  }) as Tool['inputSchema']

const common = {
  annotations: {
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: false,
    openWorldHint: false,
  },
  _meta: { securitySchemes: [{ type: 'oauth2', scopes: [scope] }] },
}

export const tools: Tool[] = [
  {
    name: 'record_meal',
    title: 'Record a meal',
    description:
      'Use this when the user says what they ate or drank. Records one meal, with all its foods and dishes (each with its ingredients), for a day. Search the web for the nutrients of each food first. Do not use it to register a food for later.',
    inputSchema: schemaOf(mealFields),
    ...common,
  },
  {
    name: 'add_usual_food',
    title: 'Register a usual food',
    description:
      'Use this when the user wants a food or drink they have again and again registered, to choose when recording meals. Search the web for its nutrients first. It does not record having eaten it.',
    inputSchema: schemaOf(foodFields),
    ...common,
  },
]

const say = (text: string, isError = false): CallToolResult => ({
  content: [{ type: 'text', text }],
  ...(isError ? { isError } : {}),
})

/** What is wrong with what was sent, for the assistant to put right. */
const wrong = (error: z.ZodError) =>
  say(
    `Not recorded. Put this right and send it again:\n${error.issues
      .slice(0, 20)
      .map(({ path, message }) => `- ${path.join('.') || 'input'}: ${message}`)
      .join('\n')}`,
    true,
  )

const failures = {
  'no-keys':
    'Not recorded: the user has not finished setting up home. Ask them to open it.',
  full: 'Not recorded: too much is waiting. Ask the user to open home once, then try again.',
}

/** Runs a tool for the user; undefined for a name that is none. */
export async function callTool(
  db: D1Database,
  userId: string,
  name: string,
  input: unknown,
): Promise<CallToolResult | undefined> {
  const at = Date.now()
  if (name === 'record_meal') {
    const read = mealFields.safeParse(input)
    if (!read.success) return wrong(read.error)
    const { date, daysAgo, foods, dishes, ...meal } = read.data
    const recordedOn = dayOf({ date, daysAgo }, at)
    const put = await putIn(db, userId, {
      kind: 'meal',
      at,
      body: {
        meal: { ...meal, foods: allFoods({ foods, dishes }), recordedOn },
      },
    })
    return put === 'put'
      ? say(
          `Recorded for ${recordedOn}. It appears when the user next opens home.`,
        )
      : say(failures[put], true)
  }
  if (name === 'add_usual_food') {
    const read = foodFields.safeParse(input)
    if (!read.success) return wrong(read.error)
    const put = await putIn(db, userId, {
      kind: 'food',
      at,
      body: { food: read.data },
    })
    return put === 'put'
      ? say('Registered. It appears when the user next opens home.')
      : say(failures[put], true)
  }
  return undefined
}
