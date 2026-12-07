/**
 * The page a list request asks for (`limit`, 1 to 100, default 50, and
 * `offset`), as the APIs took it; undefined when either is out of range.
 */
export function recordPage(query: URLSearchParams) {
  const limit = Number(query.get('limit') ?? 50)
  const offset = Number(query.get('offset') ?? 0)
  if (
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 100 ||
    !Number.isInteger(offset) ||
    offset < 0 ||
    offset > 1_000_000
  )
    return undefined
  return { limit, offset }
}
