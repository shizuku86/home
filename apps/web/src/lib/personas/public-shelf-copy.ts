import { apiFetch } from '../api/api-fetch'
import { PersonaError } from './persona-error'

import { textOf } from '../text/text'
import personasText from '../../text/personas.gen'

const say = textOf(personasText)
/** The library index the books of a copy were read at (A3). */
export interface LibraryReadAt {
  audienceId: string
  epoch: string
  version: string
}

/**
 * Replaces a public persona's copy of its shelf (`shelf`, as `shelfOf`
 * makes it). The main persona is sent without `X-Persona`.
 */
export async function putPublicShelf(
  user: string,
  personaId: string,
  shelf: string,
  readAt: LibraryReadAt,
) {
  const response = await apiFetch('/public/me/shelf', {
    method: 'PUT',
    user,
    persona: personaId === user ? undefined : personaId,
    json: { ...(JSON.parse(shelf) as object), readAt },
  })
  if (response.ok) return
  const { error } = (await response.json().catch(() => ({}))) as {
    error?: string
  }
  throw new PersonaError(
    say('public-shelf-copy.persona-error'),
    response.status,
    error === 'Stale'
      ? 'stale'
      : error === 'Not public'
        ? 'not-public'
        : undefined,
  )
}
