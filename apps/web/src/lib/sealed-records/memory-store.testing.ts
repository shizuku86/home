import type { SealedStore } from './sealed-store'

// For tests: the encrypted store kept in memory, with its versioning (each
// write names the version it replaces) and its refusals.

class Conflict extends Error {
  status = 409
}

export function memoryStore<TKind extends number>() {
  const items = new Map<
    string,
    { kind: number; version: bigint; state: number; json: string }
  >()
  let problems = {
    missing: [] as string[],
    mismatched: [] as string[],
    unlisted: [] as string[],
  }
  /** Runs before the next write, as another tab writing first. */
  let before: (() => void) | undefined
  const store: SealedStore<TKind> = {
    readAudience: async () => ({
      items: [...items.entries()].map(([id, item]) => ({ id, ...item })),
      problems,
    }),
    writeItems: async (_audience, list) => {
      const first = before
      before = undefined
      first?.()
      for (const w of list) {
        const current = items.get(w.id as string)
        if ((current?.version ?? 0n) !== (w.expectedVersion ?? 0n))
          throw new Conflict('changed')
        if (current?.state === 2) throw new Conflict('deleted')
      }
      for (const w of list)
        items.set(w.id as string, {
          kind: w.kind,
          version: (items.get(w.id as string)?.version ?? 0n) + 1n,
          state: w.json === undefined ? 2 : 1,
          json: w.json ?? '',
        })
      return list.map((w) => w.id as string)
    },
  }
  return {
    store,
    items,
    tamper: (next: typeof problems) => {
      problems = next
    },
    beforeNextWrite: (run: () => void) => {
      before = run
    },
  }
}
