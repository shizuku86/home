import { z } from '@hono/zod-openapi'

/** The kind of invite that lets one new account sign up. */
export const ACCOUNT_INVITE = 1
/**
 * Unambiguous lowercase letters and digits; 10 of them are ~49 bits. Short
 * on purpose (4.1.3): guessing one of at most 20 open invites, valid for 7
 * days, through the per-address rate limit is out of reach even from many
 * addresses (a million tries a day: about 1 in 6 million over a week).
 */
const ALPHABET = '23456789abcdefghjkmnpqrstuvwxyz'
const ID_LENGTH = 10

/** An invite's ID as a path parameter. */
export const inviteId = z
  .string()
  .regex(new RegExp(`^[${ALPHABET}]{${ID_LENGTH}}$`))

/** A new invite ID: `ID_LENGTH` letters of `ALPHABET`, evenly drawn. */
export function newId() {
  const limit = 256 - (256 % ALPHABET.length)
  let id = ''
  while (id.length < ID_LENGTH) {
    const bytes = crypto.getRandomValues(new Uint8Array(16))
    for (const byte of bytes)
      if (byte < limit && id.length < ID_LENGTH)
        id += ALPHABET[byte % ALPHABET.length]
  }
  return id
}
