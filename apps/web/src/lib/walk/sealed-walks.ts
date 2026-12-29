// The walks in encrypted storage: one item each, of kind `walk`, in the
// health records' space, which only its owner reads.

import { RecordRefused, refusedPlan } from '../sealed-records/record-refused'
import { nextUpdated } from '../sealed-records/record-times'
import { SealedEntries } from '../sealed-records/sealed-entries'
import { WALK_KIND } from './walk-types'
import type { StoredWalk, Walk, WalkStore } from './walk-types'
import { WALK_MOST_MS, isOut } from './walks'

import { textOf } from '#/lib/text/text'
import walkText from '#/text/walk.gen'

const say = textOf(walkText)

/** What the server altered or held back (8.5): the records are not used. */
export class WalkTampered extends Error {}

const isTime = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value)

/** One stored walk, refused when it is not one this page wrote. */
function parseStoredWalk(json: string): StoredWalk {
  const value = JSON.parse(json) as Partial<Record<keyof StoredWalk, unknown>>
  const { schema, startedAt, endedAt, createdAt, updatedAt } = value
  if (
    schema !== 1 ||
    !isTime(startedAt) ||
    !(endedAt === null || (isTime(endedAt) && endedAt >= startedAt)) ||
    !isTime(createdAt) ||
    !isTime(updatedAt)
  )
    throw new WalkTampered('a stored walk is not readable')
  return { schema: 1, startedAt, endedAt, createdAt, updatedAt }
}

const viewOf = (id: string, walk: StoredWalk): Walk => ({
  id,
  startedAt: walk.startedAt,
  endedAt: walk.endedAt,
  updatedAt: walk.updatedAt,
})

export interface WalkTimes {
  startedAt: number
  endedAt: number | null
}

export function createSealedWalks(deps: {
  store: WalkStore
  audienceId: string
  now?: () => number
  newId?: () => string
}) {
  const now = deps.now ?? (() => Date.now())
  const newId = deps.newId ?? (() => crypto.randomUUID())
  const entries = new SealedEntries<StoredWalk, typeof WALK_KIND>(
    deps.store,
    deps.audienceId,
    {
      kinds: [WALK_KIND],
      parse: parseStoredWalk,
      tampered: () =>
        new WalkTampered('the stored walks do not match their signed index'),
    },
  )

  const sorted = () =>
    entries.live().sort(([a, x], [b, y]) => {
      return y.value.startedAt - x.value.startedAt || (a < b ? 1 : -1)
    })

  /** Every walk, the latest first. */
  async function list(): Promise<Walk[]> {
    await entries.refresh()
    return sorted().map(([id, e]) => viewOf(id, e.value))
  }

  const add = (id: string, times: WalkTimes, at: number) => {
    const walk: StoredWalk = {
      schema: 1,
      ...times,
      createdAt: at,
      updatedAt: at,
    }
    return {
      changes: [{ id, kind: WALK_KIND, expectedVersion: 0n, value: walk }],
      result: () => viewOf(id, walk),
    } as const
  }

  /** Setting out now; already out (on another device, say), that walk. */
  async function start(): Promise<Walk> {
    const startedAt = now()
    const id = newId()
    await entries.refresh()
    return entries.change(() => {
      const out = sorted().find(([, e]) => isOut(e.value, startedAt))
      if (out)
        return { changes: [], result: () => viewOf(out[0], out[1].value) }
      const plan = add(id, { startedAt, endedAt: null }, startedAt)
      return { changes: [...plan.changes], result: plan.result }
    })
  }

  /** Back now; already said (on another device), that time stays. */
  async function end(id: string): Promise<Walk> {
    const at = now()
    await entries.refresh()
    return entries.change(() => {
      const entry = entries.get(id)
      if (!entry) return refusedPlan(say('refused.not-found'))
      if (entry.value.endedAt !== null)
        return { changes: [], result: () => viewOf(id, entry.value) }
      const next: StoredWalk = {
        ...entry.value,
        // Set out on a device whose clock is ahead: not before it.
        endedAt: Math.max(at, entry.value.startedAt),
        updatedAt: nextUpdated(at, entry.value.updatedAt),
      }
      return {
        changes: [
          { id, kind: WALK_KIND, expectedVersion: entry.version, value: next },
        ],
        result: () => viewOf(id, next),
      }
    })
  }

  /** The times as typed: `seen` corrected, or a walk forgotten added. */
  async function save(times: WalkTimes, seen?: Walk): Promise<Walk> {
    const { startedAt, endedAt } = times
    const at = now()
    if (startedAt > at || (endedAt ?? 0) > at)
      throw new RecordRefused(say('refused.future'))
    if (endedAt !== null && endedAt <= startedAt)
      throw new RecordRefused(say('refused.order'))
    if (endedAt !== null && endedAt - startedAt > WALK_MOST_MS)
      throw new RecordRefused(say('refused.long'))
    const id = newId()
    await entries.refresh()
    return entries.change(() => {
      // Only one walk is being walked: the buttons are of that one.
      if (
        isOut(times, at) &&
        entries.live().some(([i, e]) => i !== seen?.id && isOut(e.value, at))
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
      const next: StoredWalk = {
        ...entry.value,
        startedAt,
        endedAt,
        updatedAt: nextUpdated(at, entry.value.updatedAt),
      }
      return {
        changes: [
          {
            id: seen.id,
            kind: WALK_KIND,
            expectedVersion: entry.version,
            value: next,
          },
        ],
        result: () => viewOf(seen.id, next),
      }
    })
  }

  /** Deletes a walk, unless it changed since `seen` was read. */
  async function remove(seen: Walk): Promise<void> {
    await entries.refresh()
    return entries.change(() => {
      const entry = entries.get(seen.id)
      if (!entry) return refusedPlan(say('refused.not-found'))
      if (entry.value.updatedAt !== seen.updatedAt)
        return refusedPlan(say('refused.changed'))
      return {
        changes: [
          { id: seen.id, kind: WALK_KIND, expectedVersion: entry.version },
        ],
        result: () => undefined,
      }
    })
  }

  return { list, start, end, save, remove }
}

export type SealedWalks = ReturnType<typeof createSealedWalks>
