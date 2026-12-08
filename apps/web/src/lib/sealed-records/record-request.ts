/** A request to one of the record APIs, as a page sends it. */
export interface RecordRequest {
  method: string
  /** The path below the API's root, without trailing slashes ('' for it). */
  route: string
  query: URLSearchParams
  /**
   * The JSON body; an empty object when there is none, and undefined when
   * it is not a JSON object (each API refuses it where it always has).
   */
  input: Record<string, unknown> | undefined
}

/** Reads one request (`path` below the API's root, query included). */
export function readRecordRequest(
  method: string,
  path: string,
  body?: unknown,
): RecordRequest {
  const url = new URL(path || '/', 'https://records.invalid')
  const input = (body ?? {}) as Record<string, unknown>
  return {
    method,
    route: url.pathname.replace(/\/+$/, ''),
    query: url.searchParams,
    input:
      typeof input !== 'object' || Array.isArray(input) ? undefined : input,
  }
}

/**
 * The record a route names (`/{id}`, or `/{id}/{action}` when `action` is
 * given), decoded; undefined for any other route.
 */
export function recordIdOf(route: string, action?: string) {
  const match = (
    action ? new RegExp(`^/([^/]+)/${action}$`) : /^\/([^/]+)$/
  ).exec(route)
  return match ? decodeURIComponent(match[1]) : undefined
}
