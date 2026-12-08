import { fail } from '../sealed-records/record-response'
import type { RecordResponse } from '../sealed-records/record-response'

/** A request refused, carrying the answer that says why. */
export class Refusal extends Error {
  constructor(readonly response: RecordResponse) {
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
