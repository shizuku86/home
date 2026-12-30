// The spans in encrypted storage: one item each, of the kind given,
// in the health records' space, which only its owner reads.

import { RecordRefused, refusedPlan } from '../sealed-records/record-refused'
import { nextUpdated } from '../sealed-records/record-times'
import { SealedEntries } from '../sealed-records/sealed-entries'
import type { Span, SpanKind, SpanStore, StoredSpan } from './span-types'
import { SPAN_MOST_MS, isOpen } from './spans'

/** What is said when a change is refused. */
export type SpanRefusal =
  `refused.${'not-found' | 'changed' | 'future' | 'out' | 'order' | 'long'}`

/** What the server altered or held back (8.5): the records are not used. */
export class SpanTampered extends Error {}

const isTime = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value)

/** One stored span, refused when it is not one this page wrote. */
function parseStoredSpan(json: string): StoredSpan {
  const value = JSON.parse(json) as Partial<Record<keyof StoredSpan, unknown>>
  const { schema, startedAt, endedAt, hold, createdAt, updatedAt } = value
  if (
    schema !== 1 ||
    !isTime(startedAt) ||
    !(endedAt === null || (isTime(endedAt) && endedAt >= startedAt)) ||
    !(hold === undefined || isTime(hold)) ||
    !isTime(createdAt) ||
    !isTime(updatedAt)
  )
    throw new SpanTampered('a stored span is not readable')
  return {
    schema: 1,
    startedAt,
    endedAt,
    ...(hold === undefined ? {} : { hold }),
    createdAt,
    updatedAt,
  }
}

const viewOf = (id: string, span: StoredSpan): Span => ({
  id,
  startedAt: span.startedAt,
  endedAt: span.endedAt,
  ...(span.hold === undefined ? {} : { hold: span.hold }),
  updatedAt: span.updatedAt,
})

export interface SpanTimes {
  startedAt: number
  endedAt: number | null
}

export function createSealedSpans(deps: {
  store: SpanStore
  audienceId: string
  kind: SpanKind
  say: (key: SpanRefusal) => string
  now?: () => number
  newId?: () => string
}) {
  const { kind, say } = deps
  const now = deps.now ?? (() => Date.now())
  const newId = deps.newId ?? (() => crypto.randomUUID())
  const entries = new SealedEntries<StoredSpan, SpanKind>(
    deps.store,
    deps.audienceId,
    {
      kinds: [kind],
      parse: parseStoredSpan,
      tampered: () =>
        new SpanTampered('the stored spans do not match their signed index'),
    },
  )

  const sorted = () =>
    entries.live().sort(([a, x], [b, y]) => {
      return y.value.startedAt - x.value.startedAt || (a < b ? 1 : -1)
    })

  /** Every span, the latest first. */
  async function list(): Promise<Span[]> {
    await entries.refresh()
    return sorted().map(([id, e]) => viewOf(id, e.value))
  }

  const add = (
    id: string,
    times: SpanTimes & { hold?: number },
    at: number,
  ) => {
    const span: StoredSpan = {
      schema: 1,
      ...times,
      createdAt: at,
      updatedAt: at,
    }
    return {
      changes: [{ id, kind, expectedVersion: 0n, value: span }],
      result: () => viewOf(id, span),
    } as const
  }

  /** Beginning now; one going on (on another device, say), that one. */
  async function start(hold?: number): Promise<Span> {
    const startedAt = now()
    const id = newId()
    await entries.refresh()
    return entries.change(() => {
      const out = sorted().find(([, e]) => isOpen(e.value, startedAt))
      if (out)
        return { changes: [], result: () => viewOf(out[0], out[1].value) }
      const plan = add(
        id,
        { startedAt, endedAt: null, ...(hold === undefined ? {} : { hold }) },
        startedAt,
      )
      return { changes: [...plan.changes], result: plan.result }
    })
  }

  /** Ended now; already said (on another device), that time stays. */
  async function end(id: string): Promise<Span> {
    const at = now()
    await entries.refresh()
    return entries.change(() => {
      const entry = entries.get(id)
      if (!entry) return refusedPlan(say('refused.not-found'))
      if (entry.value.endedAt !== null)
        return { changes: [], result: () => viewOf(id, entry.value) }
      const next: StoredSpan = {
        ...entry.value,
        // Begun on a device whose clock is ahead: not before it.
        endedAt: Math.max(at, entry.value.startedAt),
        updatedAt: nextUpdated(at, entry.value.updatedAt),
      }
      return {
        changes: [{ id, kind, expectedVersion: entry.version, value: next }],
        result: () => viewOf(id, next),
      }
    })
  }

  /** The times as typed: `seen` corrected, or one forgotten added. */
  async function save(times: SpanTimes, seen?: Span): Promise<Span> {
    const { startedAt, endedAt } = times
    const at = now()
    if (startedAt > at || (endedAt ?? 0) > at)
      throw new RecordRefused(say('refused.future'))
    if (endedAt !== null && endedAt <= startedAt)
      throw new RecordRefused(say('refused.order'))
    if (endedAt !== null && endedAt - startedAt > SPAN_MOST_MS)
      throw new RecordRefused(say('refused.long'))
    const id = newId()
    await entries.refresh()
    return entries.change(() => {
      // Only one goes on at a time: the buttons are of that one.
      if (
        isOpen(times, at) &&
        entries.live().some(([i, e]) => i !== seen?.id && isOpen(e.value, at))
      )
        return refusedPlan(say('refused.out'))
      if (!seen) {
        const plan = add(id, times, at)
        return { changes: [...plan.changes], result: plan.result }
      }
      const entry = entries.get(seen.id)
      if (!entry) return refusedPlan(say('refused.not-found'))
      if (entry.value.updatedAt !== seen.updatedAt)
        return refusedPlan(say('refused.changed'))
      const next: StoredSpan = {
        ...entry.value,
        startedAt,
        endedAt,
        updatedAt: nextUpdated(at, entry.value.updatedAt),
      }
      return {
        changes: [
          {
            id: seen.id,
            kind,
            expectedVersion: entry.version,
            value: next,
          },
        ],
        result: () => viewOf(seen.id, next),
      }
    })
  }

  /** Deletes a span, unless it changed since `seen` was read. */
  async function remove(seen: Span): Promise<void> {
    await entries.refresh()
    return entries.change(() => {
      const entry = entries.get(seen.id)
      if (!entry) return refusedPlan(say('refused.not-found'))
      if (entry.value.updatedAt !== seen.updatedAt)
        return refusedPlan(say('refused.changed'))
      return {
        changes: [{ id: seen.id, kind, expectedVersion: entry.version }],
        result: () => undefined,
      }
    })
  }

  return { list, start, end, save, remove }
}

export type SealedSpans = ReturnType<typeof createSealedSpans>
