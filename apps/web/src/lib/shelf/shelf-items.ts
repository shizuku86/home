/** The kinds of the items in the followers audience (ItemKind codes). */
export const SHELF = 1
export const SLEEP = 6

/** The live item of `kind`: at most one of each in the followers audience. */
export function liveItem<T extends { kind: number; state: number }>(
  items: T[],
  kind: number,
) {
  return items.find((item) => item.state === 1 && item.kind === kind)
}
