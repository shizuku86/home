/**
 * A request the encrypted records refuse (what was sent is not valid, or
 * the record is gone), with the message the page shows as it is.
 */
export class RecordRefused extends Error {}

/** A plan for the records that writes nothing and refuses with `message`. */
export const refusedPlan = (
  message: string,
): { changes: never[]; result: () => never } => ({
  changes: [],
  result: () => {
    throw new RecordRefused(message)
  },
})
