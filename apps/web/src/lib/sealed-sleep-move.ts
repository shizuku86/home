import { SLEEP_KIND, parseStored } from './sealed-sleep'
import type { SleepStore, SleepView, StoredSleep } from './sealed-sleep'

// Moves the plaintext sleep records into encrypted storage (docs/e2ee-design.md
// stage 6, as 9.2 for the library): every record encrypted here and sent
// under its own ID, read back and compared, and only then the switch, over
// exactly the records read. It runs by itself once the keys are open: the
// records are small and nothing is asked of the user. The server deletes
// the plaintext rows as it records the move.

export interface SleepMoveState {
  sealed: boolean
  audienceId: string | null
  count: number
  latest: number
  /** Raised by every change to the records (see the API). */
  revision: number
}

export interface SleepMoveDeps {
  store: SleepStore
  /** GET /api/v1/sleep/sealed. */
  state: () => Promise<SleepMoveState>
  /** One page of the plaintext records (GET /api/v1/sleep). */
  page: (offset: number) => Promise<SleepView[]>
  /**
   * The audience the move writes to: the one an earlier, unfinished move
   * kept in the vault, else a new one kept there before anything is written.
   */
  audience: () => Promise<string>
  /** POST /api/v1/sleep/sealed: false when the records changed meanwhile. */
  markSealed: (move: {
    audienceId: string
    count: number
    latest: number
    revision: number
  }) => Promise<boolean>
}

/** The records changed while they were moved: move them again. */
export class SleepMoveConflict extends Error {}

const PAGE = 100

function storedOf(view: SleepView): StoredSleep {
  return {
    schema: 1,
    sleptAt: view.sleptAt,
    wokeAt: view.wokeAt,
    createdAt: Date.parse(view.createdAt),
    updatedAt: Date.parse(view.updatedAt),
  }
}

const same = (a: StoredSleep, b: StoredSleep) =>
  a.sleptAt === b.sleptAt &&
  a.wokeAt === b.wokeAt &&
  a.createdAt === b.createdAt &&
  a.updatedAt === b.updatedAt

/**
 * Runs the move once. Resolves with the audience the records are in now,
 * or throws (SleepMoveConflict when they changed meanwhile: nothing is
 * lost, and the next run sends only what differs).
 */
export async function moveSleep(deps: SleepMoveDeps): Promise<string> {
  const before = await deps.state()
  if (before.sealed && before.audienceId) return before.audienceId

  const plain: SleepView[] = []
  for (let offset = 0; ; offset += PAGE) {
    const page = await deps.page(offset)
    plain.push(...page)
    if (page.length < PAGE) break
  }
  if (plain.length !== before.count) throw new SleepMoveConflict()

  const audienceId = await deps.audience()
  const read = async () => {
    const content = await deps.store.readAudience(audienceId)
    const { missing, mismatched, unlisted } = content.problems
    if (missing.length || mismatched.length || unlisted.length)
      throw new Error('the moved sleep records do not match their index')
    return new Map(
      content.items
        .filter((item) => item.kind === SLEEP_KIND)
        .map((item) => [item.id, item]),
    )
  }

  // What an earlier, unfinished run sent stays; only what differs is sent.
  const existing = await read()
  const wanted = new Map(plain.map((view) => [view.id, storedOf(view)]))
  const writes: {
    kind: typeof SLEEP_KIND
    id: string
    json?: string
    expectedVersion: bigint
  }[] = []
  for (const [id, record] of wanted) {
    const item = existing.get(id)
    if (item && item.state !== 1)
      // Removed by an earlier run, and back in plaintext: cannot be.
      throw new Error('a moved sleep record was removed')
    if (item && same(parseStored(item.json), record)) continue
    writes.push({
      kind: SLEEP_KIND,
      id,
      json: JSON.stringify(record),
      expectedVersion: item?.version ?? 0n,
    })
  }
  // Removed from the plaintext records since an earlier run sent them.
  for (const [id, item] of existing)
    if (item.state === 1 && !wanted.has(id))
      writes.push({ kind: SLEEP_KIND, id, expectedVersion: item.version })
  if (writes.length) await deps.store.writeItems(audienceId, writes)

  // Read back and compare every record before switching.
  const moved = await read()
  for (const [id, record] of wanted) {
    const item = moved.get(id)
    if (!item || item.state !== 1 || !same(parseStored(item.json), record))
      throw new Error('a moved sleep record does not match')
  }
  for (const [id, item] of moved)
    if (item.state === 1 && !wanted.has(id))
      throw new Error('an extra sleep record was moved')

  const marked = await deps.markSealed({
    audienceId,
    count: before.count,
    latest: before.latest,
    revision: before.revision,
  })
  if (!marked) throw new SleepMoveConflict()
  return audienceId
}
