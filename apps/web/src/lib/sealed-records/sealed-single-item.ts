import type { SealedStore } from './sealed-store'

// One item of a kind in an audience, kept as `{schema: 1, ...value,
// updatedAt}`: the sleep settings and the night settings. Two tabs may each
// have added one; the newest is read, and writing keeps only it.

export interface SealedSingleItemDeps<TKind extends number, TValue> {
  store: SealedStore<TKind>
  audienceId: string
  kind: TKind
  /** The value from what was stored (without `schema` and `updatedAt`). */
  valueOf: (stored: Record<string, unknown>) => TValue | undefined
  /** What the item holds, for the errors. */
  name: string
  now?: () => number
  newId?: () => string
}

type Live<TValue> = {
  id: string
  version: bigint
  value: TValue
  updatedAt: number
}

export function createSealedSingleItem<
  TKind extends number,
  TValue extends object,
>(deps: SealedSingleItemDeps<TKind, TValue>) {
  const now = deps.now ?? (() => Date.now())
  const newId = deps.newId ?? (() => crypto.randomUUID())

  /** Every live item of the kind; the newest first (then by ID). */
  async function read(): Promise<Live<TValue>[]> {
    const content = await deps.store.readAudience(deps.audienceId)
    const { missing, mismatched, unlisted } = content.problems
    if (missing.length || mismatched.length || unlisted.length)
      throw new Error(`the stored ${deps.name} do not match their index`)
    const live: Live<TValue>[] = []
    for (const item of content.items) {
      if (item.kind !== deps.kind || item.state !== 1) continue
      const parsed = JSON.parse(item.json) as unknown
      const { schema, updatedAt, ...rest } =
        typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
          ? (parsed as Record<string, unknown>)
          : {}
      const value = deps.valueOf(rest)
      if (schema !== 1 || !value || typeof updatedAt !== 'number')
        throw new Error(`the stored ${deps.name} are not readable`)
      live.push({ id: item.id, version: item.version, value, updatedAt })
    }
    return live.sort(
      (a, b) =>
        b.updatedAt - a.updatedAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
    )
  }

  /** The newest value; undefined until one is saved. */
  async function get(): Promise<TValue | undefined> {
    return (await read()).at(0)?.value
  }

  /**
   * Stores `value` in the newest item (a new one if there is none) and
   * removes the others.
   */
  async function put(value: TValue) {
    for (let attempt = 1; ; attempt++) {
      const live = await read()
      const newest = live.at(0)
      const others = live.slice(1)
      try {
        await deps.store.writeItems(deps.audienceId, [
          {
            kind: deps.kind,
            id: newest?.id ?? newId(),
            json: JSON.stringify({ schema: 1, ...value, updatedAt: now() }),
            expectedVersion: newest?.version ?? 0n,
          },
          ...others.map((o) => ({
            kind: deps.kind,
            id: o.id,
            expectedVersion: o.version,
          })),
        ])
        return
      } catch (cause) {
        if ((cause as { status?: number }).status === 409 && attempt < 3)
          continue
        throw cause
      }
    }
  }

  return { get, put }
}
