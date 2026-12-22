import { listPersonas } from './persona-accounts'
import type { Persona } from './persona'

// The personas of the signed-in user, read once per tab and kept here, so
// each page shows them at once and reads them again behind.

let known: { user: string; personas: Persona[] } | undefined

/** The personas last read for `user`, if any. */
export function knownPersonas(user: string | undefined) {
  return known && known.user === user ? known.personas : undefined
}

/** Reads the personas of `user` again, and keeps them. */
export async function loadPersonas(user: string) {
  const personas = await listPersonas()
  known = { user, personas }
  return personas
}
