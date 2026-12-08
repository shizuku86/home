/** A request to one of the record APIs, as a page sends it. */
export interface RecordRequest {
  method: string
  /** The path below the API's root, without trailing slashes ('' for it). */
  route: string
  query: URLSearchParams
  /** The JSON body; an empty object when there is none. */
  input: Record<string, unknown>
}

/**
 * Reads one request (`path` below the API's root, query included);
 * undefined when its body is not a JSON object, which the API refuses.
 */
export function readRecordRequest(
  method: string,
  path: string,
  body?: unknown,
): RecordRequest | undefined {
  const url = new URL(path || '/', 'https://records.invalid')
  const input = (body ?? {}) as Record<string, unknown>
  if (typeof input !== 'object' || Array.isArray(input)) return undefined
  return {
    method,
    route: url.pathname.replace(/\/+$/, ''),
    query: url.searchParams,
    input,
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
