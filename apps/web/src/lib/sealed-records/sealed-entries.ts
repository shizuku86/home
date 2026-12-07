import type { SealedStore } from './sealed-store'

export type SealedEntry<T, TKind extends number> = {
  version: bigint
  kind: TKind
  value: T
}

/** A record written (or, without `value`, deleted) over the version read. */
export type SealedChange<T, TKind extends number> = {
  id: string
  kind: TKind
  expectedVersion: bigint
  value?: T
}

/** What a request changes, planned on the records as they are. */
export type SealedPlan<T, TKind extends number, TResult> = {
  changes: SealedChange<T, TKind>[]
  result: () => TResult
}

/**
 * The records of some kinds in one audience, as last read from the
 * encrypted store, and the writes to them: read once, then kept in step
 * with what is written here. Books, items, meals and sleep all keep their
 * records this way.
 */
export class SealedEntries<T, TKind extends number> {
  private entries = new Map<string, SealedEntry<T, TKind>>()
  private loaded: Promise<void> | undefined
  /** A read started for a request; requests made meanwhile share it. */
  private reading: Promise<void> | undefined
  /** The audience's index as last read. */
  latestIndex: { epoch: string; version: string } | undefined

  constructor(
    private readonly store: SealedStore<TKind>,
    readonly audienceId: string,
    private readonly options: {
      kinds: readonly TKind[]
      /** Reads one stored record, refusing a format it does not know. */
      parse: (json: string, kind: TKind) => T
      /** What the server altered or held back (8.5): nothing is used. */
      tampered: () => Error
    },
  ) {}

  async reload() {
    const content = await this.store.readAudience(this.audienceId)
    const { missing, mismatched, unlisted } = content.problems
    if (missing.length || mismatched.length || unlisted.length)
      throw this.options.tampered()
    const next = new Map<string, SealedEntry<T, TKind>>()
    for (const item of content.items) {
      const kind = item.kind as TKind
      if (!this.options.kinds.includes(kind) || item.state !== 1) continue
      next.set(item.id, {
        version: item.version,
        kind,
        value: this.options.parse(item.json, kind),
      })
    }
    this.entries = next
    this.latestIndex = content.latestIndex
  }

  ensureLoaded() {
    this.loaded ??= this.reload().catch((cause: unknown) => {
      this.loaded = undefined
      throw cause
    })
    return this.loaded
  }

  /** Reads again on the next use. */
  forget() {
    this.loaded = undefined
  }

  /**
   * Reads the records again before a request: another tab or device may
   * have added one (a new item does not conflict with changing another).
   * A write made after this read still conflicts on the audience's index,
   * and is planned again.
   */
  refresh() {
    if (!this.reading) {
      this.loaded = undefined
      const current = this.ensureLoaded().finally(() => {
        if (this.reading === current) this.reading = undefined
      })
      this.reading = current
    }
    return this.reading
  }

  /**
   * Runs `plan` on the current records and writes what it returns; on a
   * conflict (another tab or device wrote), reads again and plans again.
   */
  async change<TResult>(
    plan: () => SealedPlan<T, TKind, TResult>,
  ): Promise<TResult> {
    await this.ensureLoaded()
    for (let attempt = 1; ; attempt++) {
      const { changes, result } = plan()
      if (changes.length === 0) return result()
      try {
        await this.store.writeItems(
          this.audienceId,
          changes.map((c) => ({
            kind: c.kind,
            id: c.id,
            json: c.value && JSON.stringify(c.value),
            expectedVersion: c.expectedVersion,
          })),
        )
      } catch (cause) {
        // Groups written before a conflict stay written: read them back.
        this.loaded = undefined
        const conflict = (cause as { status?: number }).status === 409
        await this.ensureLoaded()
        if (conflict && attempt < 3) continue
        throw cause
      }
      for (const c of changes)
        if (c.value)
          this.entries.set(c.id, {
            version: c.expectedVersion + 1n,
            kind: c.kind,
            value: c.value,
          })
        else this.entries.delete(c.id)
      return result()
    }
  }

  get(id: string) {
    return this.entries.get(id)
  }

  live() {
    return [...this.entries.entries()]
  }
}
