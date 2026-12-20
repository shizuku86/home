/**
 * The items of a checked list (a routine's steps, the chores) that can be
 * kept: 1 to `most`, each one `itemOf` takes, IDs not repeated; undefined
 * otherwise.
 */
export function checkListOf<T extends { id: string }>(
  value: unknown,
  most: number,
  itemOf: (value: unknown) => T | undefined,
): T[] | undefined {
  if (!Array.isArray(value) || value.length < 1 || value.length > most)
    return undefined
  const items: T[] = []
  for (const given of value) {
    const item = itemOf(given)
    if (!item) return undefined
    items.push(item)
  }
  return new Set(items.map((i) => i.id)).size === items.length
    ? items
    : undefined
}
