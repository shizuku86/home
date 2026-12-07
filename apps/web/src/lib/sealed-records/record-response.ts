/** An answer to a request, in the shape the server's API gives it. */
export type RecordResponse = { status: number; json?: unknown }

export const answer = (status: number, json?: unknown): RecordResponse => ({
  status,
  json,
})

export const fail = (status: number, error: string, extra?: object) =>
  answer(status, { error, ...extra })

export const invalid = () => fail(400, 'Invalid request')

export const notFound = () => fail(404, 'Not found')
