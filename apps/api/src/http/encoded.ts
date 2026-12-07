import { z } from '@hono/zod-openapi'

/** Unpadded base64url of exactly `bytes` bytes, or of at most `max` bytes. */
export function base64url(limits: { bytes?: number; max?: number }) {
  return z
    .string()
    .regex(/^[A-Za-z0-9_-]+$/)
    .refine((value) => {
      if (value.length % 4 === 1) return false
      const length = Math.floor((value.length * 3) / 4)
      if (limits.bytes !== undefined) return length === limits.bytes
      return length <= (limits.max ?? 0)
    })
}

/** Unpadded base64url of at most `chars` characters, possibly empty. */
export const base64urlChars = (chars: number) =>
  z
    .string()
    .max(chars)
    .regex(/^[A-Za-z0-9_-]*$/)
    .refine((v) => v.length % 4 !== 1)

/**
 * A whole number as a decimal string. Versions and epochs are stored as D1
 * integers and read back as JavaScript numbers: kept exact.
 */
export const decimal = z
  .string()
  .regex(/^(0|[1-9][0-9]{0,15})$/)
  .refine((v) => Number(v) <= Number.MAX_SAFE_INTEGER)
