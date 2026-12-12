import type { SealedStore } from '../sealed-records/sealed-store'
import { NIGHT_EVENT_KIND, nightEventOf } from './night-event'
import type { NightEvent, RecordedNightEvent } from './night-event'
import { marksOf } from './night-marks'
import type { NightMark } from './night-marks'

// The night's events in encrypted storage: a record each (kind
// `nightEvent` = 9) in the sleep records' audience, its id the event's,
// so writing the same event again makes no second record
// (docs/windows-app-design.md 7).

/** An event as stored (encrypted) in its item: version 1 of the format. */
export interface StoredNightEvent {
  schema: 1
  event: NightEvent
  /** When this page wrote it (ms). */
  savedAt: number
}

/** The parts of the encrypted store the events use. */
export type NightEventStore = SealedStore<typeof NIGHT_EVENT_KIND>

export interface SealedNightEventsDeps {
  store: NightEventStore
  audienceId: string
  now?: () => number
}

export function createSealedNightEvents(deps: SealedNightEventsDeps) {
  const now = deps.now ?? (() => Date.now())

  /** The audience's items, once they match their signed index. */
  async function items() {
    const content = await deps.store.readAudience(deps.audienceId)
    const { missing, mismatched, unlisted } = content.problems
    if (missing.length || mismatched.length || unlisted.length)
      throw new Error('the stored sleep records do not match their index')
    return content.items
  }

  /** The ids of every item in the audience (an id is never used twice). */
  async function idsHeld() {
    return new Set((await items()).map((item) => item.id))
  }

  /**
   * Writes the events the records do not have yet; answers which of the
   * events and of `checked` the records have afterwards.
   */
  async function record(
    events: RecordedNightEvent[],
    checked: string[],
  ): Promise<string[]> {
    for (let attempt = 1; ; attempt++) {
      const held = await idsHeld()
      const missing = events.filter((e) => !held.has(e.id))
      try {
        if (missing.length)
          await deps.store.writeItems(
            deps.audienceId,
            missing.map((e) => ({
              kind: NIGHT_EVENT_KIND,
              id: e.id,
              json: JSON.stringify({
                schema: 1,
                event: e.event,
                savedAt: now(),
              } satisfies StoredNightEvent),
              expectedVersion: 0n,
            })),
          )
        for (const e of missing) held.add(e.id)
        const asked = new Set([...events.map((e) => e.id), ...checked])
        return [...asked].filter((id) => held.has(id))
      } catch (cause) {
        // Another window wrote one of them first: read again.
        if ((cause as { status?: number }).status === 409 && attempt < 3)
          continue
        throw cause
      }
    }
  }

  /** The marks of every event recorded (the newest first). */
  async function marks(): Promise<NightMark[]> {
    const events = (await items()).flatMap((item) => {
      if (item.kind !== NIGHT_EVENT_KIND || item.state !== 1) return []
      try {
        const stored = JSON.parse(item.json) as Partial<StoredNightEvent>
        const event = stored.schema === 1 && nightEventOf(stored.event)
        return event ? [event] : []
      } catch {
        return []
      }
    })
    return marksOf(events)
  }

  return { record, marks }
}

export type SealedNightEvents = ReturnType<typeof createSealedNightEvents>
