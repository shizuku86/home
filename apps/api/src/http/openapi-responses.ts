import { z } from '@hono/zod-openapi'

/** A JSON response of an OpenAPI route. */
export const json = <T extends z.ZodType>(schema: T, description: string) => ({
  content: { 'application/json': { schema } },
  description,
})

/** A required JSON request body of an OpenAPI route. */
export const body = <T extends z.ZodType>(schema: T) => ({
  body: { required: true, content: { 'application/json': { schema } } },
})

/** Every refusal answers `{ error }`. */
export const errorSchema = z.object({ error: z.string() })

/** A refusal, as a response of an OpenAPI route. */
export const errorResponse = (description: string) =>
  json(errorSchema, description)

/** `{ ok: true }`: done, with nothing more to say. */
export const okResponse = json(z.object({ ok: z.literal(true) }), 'Done')
