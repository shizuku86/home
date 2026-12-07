import { z } from '@hono/zod-openapi'

import { base64url, decimal } from '../http/encoded'
import { errorResponse } from '../http/openapi-responses'

const MiB = 1024 * 1024
export const PASSWORD = 1
export const RECOVERY = 2
const ARGON2ID13 = 1
const NO_KDF = 2
const ZERO_SALT = 'AAAAAAAAAAAAAAAAAAAAAA' // 16 zero bytes

const bundleFields = z.object({
  kind: z.union([z.literal(PASSWORD), z.literal(RECOVERY)]),
  kdf: z.union([z.literal(ARGON2ID13), z.literal(NO_KDF)]),
  opslimit: decimal,
  memlimit: decimal,
  salt: base64url({ bytes: 16 }),
  nonce: base64url({ bytes: 24 }),
  ciphertext: base64url({ max: 2048 }),
})
export const bundleSchema = bundleFields
  .strict()
  // Only the combinations of appendix A.4 (checked again by the browser).
  .refine((bundle) => {
    const ops = Number(bundle.opslimit)
    const mem = Number(bundle.memlimit)
    if (bundle.kind === PASSWORD)
      return (
        bundle.kdf === ARGON2ID13 &&
        ops >= 2 &&
        ops <= 10 &&
        mem >= 32 * MiB &&
        mem <= 256 * MiB
      )
    return (
      bundle.kdf === NO_KDF &&
      ops === 0 &&
      mem === 0 &&
      bundle.salt === ZERO_SALT
    )
  })
export const vaultSchema = z
  .object({
    version: decimal,
    nonce: base64url({ bytes: 24 }),
    ciphertext: base64url({ max: MiB }),
  })
  .strict()
export const accountSchema = z
  .object({
    keyVersion: decimal,
    signingPublicKey: base64url({ bytes: 32 }),
    receivingPublicKey: base64url({ bytes: 32 }),
    createdAt: decimal,
    signature: base64url({ bytes: 64 }),
    bundles: z.array(bundleSchema).length(2),
    vault: vaultSchema,
  })
  .strict()

/** What a read returns: the stored bundles with their revision. */
export const storedAccountSchema = accountSchema.extend({
  bundles: z.array(bundleFields.extend({ revision: decimal })),
})

/** The refusals of the keys routes. */
export const keyErrors = {
  400: errorResponse('Invalid request'),
  401: errorResponse('Unauthorized'),
  409: errorResponse('The stored state changed or already exists'),
}
