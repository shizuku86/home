import { z } from '@hono/zod-openapi'

import { base64url, base64urlChars, decimal } from '../http/encoded'
import { errorResponse } from '../http/openapi-responses'

/** An audience's or item's ID: a UUID. */
export const id = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/)
// D1 stores at most about 2 MB per value.
const MAX_CIPHERTEXT = 1_000_000
const MAX_INDEX = 1_900_000
/** The most items one request writes: D1 runs each as two statements. */
export const MAX_BATCH = 20

/** The refusals of the audiences and items routes. */
export const sealedErrors = {
  400: errorResponse('Invalid request'),
  401: errorResponse('Unauthorized'),
  403: errorResponse('Not the owner, or not a member'),
  404: errorResponse('Not found'),
  409: errorResponse('The stored version changed; read it again'),
}

/** An audience's signed statement: who reads it, at which epochs. */
export const statementFields = {
  version: decimal,
  writeEpoch: decimal,
  readableEpochs: z.array(decimal).min(1).max(2),
  statement: base64urlChars(16_384),
  signature: base64url({ bytes: 64 }),
}

/** An audience's encrypted index of one epoch, as written. */
export const sealedIndex = z
  .object({
    epoch: decimal,
    expectedVersion: decimal,
    version: decimal,
    nonce: base64url({ bytes: 24 }),
    body: base64urlChars(MAX_INDEX),
    signature: base64url({ bytes: 64 }),
  })
  .strict()

/** One encrypted item, as written. */
export const sealedRow = z
  .object({
    kind: z.number().int().min(1).max(15),
    audienceId: id,
    epoch: decimal,
    version: decimal,
    state: z.union([z.literal(1), z.literal(2)]),
    contentId: base64url({ bytes: 16 }),
    wrapNonce: base64url({ bytes: 24 }),
    wrappedDataKey: base64url({ bytes: 48 }),
    contentNonce: base64url({ bytes: 24 }),
    ciphertext: base64urlChars(MAX_CIPHERTEXT),
  })
  .strict()
