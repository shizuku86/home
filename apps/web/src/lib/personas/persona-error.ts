import { ApiError } from '../api/api-error'
import type { ApiFailure } from '../api/api-request'

import { textOf } from '../text/text'
import personasText from '../../text/personas.gen'

const say = textOf(personasText)
export class PersonaError extends ApiError {
  constructor(
    message: string,
    status?: number,
    /** Why a public copy was refused: its books were out of date, or the
     * account is no longer public. */
    readonly reason?: 'stale' | 'not-public',
  ) {
    super(message, status)
  }
}

/** How a refused change to a persona is said. */
export const personaFailure: ApiFailure = {
  messages: {
    get 409() {
      return say('persona-error.text')
    },
    get 403() {
      return say('persona-error.text-2')
    },
    get 400() {
      return say('persona-error.text-3')
    },
  },
  get fallback() {
    return say('persona-error.fallback')
  },
  error: (message, status) => new PersonaError(message, status),
}
