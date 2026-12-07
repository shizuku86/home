import { useEffect, useState } from 'react'

/** Where a kind of records is for the pages: open in this tab, or not. */
export type SpaceState<TEngine> =
  | { kind: 'open'; engine: TEngine }
  /** The keys are closed (or not made yet): nothing can be read. */
  | { kind: 'locked' }

/** The keys are closed: the records cannot be read in this tab. */
export class SpaceLocked extends Error {}

/**
 * Hands the pages the open records of one kind (the books, the items, the
 * meals, the sleep records). Set by its provider while it renders; until
 * it is known, requests wait for it, and fail after a while.
 */
export class SpaceRoute<TEngine> {
  private state!: Promise<SpaceState<TEngine>>
  private shown: SpaceState<TEngine> | undefined
  private resolve: ((state: SpaceState<TEngine>) => void) | undefined
  private readonly listeners = new Set<() => void>()

  constructor(
    private readonly messages: {
      /** Shown when the keys are closed. */
      locked: string
      /** Shown when the records did not open in time. */
      notOpened: string
    },
    private readonly timeoutMs = 20_000,
  ) {
    this.pending()
  }

  private pending() {
    if (this.resolve) return
    this.state = new Promise((resolve) => (this.resolve = resolve))
  }

  /** The state now; undefined while it is not known (opening). */
  set(next: SpaceState<TEngine> | undefined) {
    if (next) {
      this.resolve?.(next)
      this.resolve = undefined
      this.state = Promise.resolve(next)
    } else this.pending()
    const shown = this.shown
    const same =
      next?.kind === shown?.kind &&
      (next?.kind !== 'open' ||
        shown?.kind !== 'open' ||
        next.engine === shown.engine)
    this.shown = next
    // Set while the provider renders: the pages hear of it right after.
    if (!same)
      queueMicrotask(() => {
        for (const listener of this.listeners) listener()
      })
  }

  /** The engine open now, if any. */
  current() {
    return this.shown?.kind === 'open' ? this.shown.engine : undefined
  }

  /** Where the records are now, re-rendering when it changes. */
  useStatus(): SpaceState<TEngine>['kind'] | 'opening' {
    const [, rerender] = useState(0)
    useEffect(() => {
      const listener = () => rerender((n) => n + 1)
      this.listeners.add(listener)
      return () => {
        this.listeners.delete(listener)
      }
    }, [])
    return this.shown?.kind ?? 'opening'
  }

  /** The open engine, waiting while it opens; throws when it cannot. */
  async open(): Promise<TEngine> {
    let timer: ReturnType<typeof setTimeout> | undefined
    try {
      const state = await Promise.race([
        this.state,
        new Promise<never>((_, reject) => {
          timer = setTimeout(
            () => reject(new Error(this.messages.notOpened)),
            this.timeoutMs,
          )
        }),
      ])
      if (state.kind === 'locked') throw new SpaceLocked(this.messages.locked)
      return state.engine
    } finally {
      clearTimeout(timer)
    }
  }
}
