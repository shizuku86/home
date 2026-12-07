import { fail } from './library-response'
import type { LibraryResponse } from './library-response'

/** A request refused, carrying the answer that says why. */
export class Refusal extends Error {
  constructor(readonly response: LibraryResponse) {
    super('refused')
  }
}

export const refuse = (
  status: number,
  error: string,
  extra?: object,
): never => {
  throw new Refusal(fail(status, error, extra))
}
