// The sleep settings in encrypted storage (docs/e2ee-design.md 5.1.6): one
// item, of kind `sleepSettings`, in the sleep records' audience. Until the
// first time they are read here, the settings are the server's plaintext
// ones: they are copied into the item, and the server's are deleted.

export const SLEEP_SETTINGS_KIND = 8

export interface SleepSettingsValue {
  dayStartHour: number
  prompt: boolean
  bedtimeLock: boolean
}

interface StoredSettings extends SleepSettingsValue {
  schema: 1
  updatedAt: number
}

export interface SettingsStore {
  readAudience: (audienceId: string) => Promise<{
    items: {
      id: string
      kind: number
      version: bigint
      state: number
      json: string
    }[]
    problems: { missing: string[]; mismatched: string[]; unlisted: string[] }
  }>
  writeItems: (
    audienceId: string,
    writes: {
      kind: typeof SLEEP_SETTINGS_KIND
      id?: string
      json?: string
      expectedVersion?: bigint
    }[],
  ) => Promise<string[]>
}

export interface SealedSleepSettingsDeps {
  store: SettingsStore
  audienceId: string
  /** The server's plaintext settings (its defaults when there are none). */
  legacy: { read: () => Promise<unknown>; forget: () => Promise<void> }
  now?: () => number
  newId?: () => string
}

/** The settings as the API takes them; undefined when refused. */
export function settingsValueOf(
  value: unknown,
): SleepSettingsValue | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    return undefined
  const given = value as Record<string, unknown>
  const hour = given.dayStartHour
  if (
    typeof hour !== 'number' ||
    !Number.isInteger(hour) ||
    hour < 0 ||
    hour > 23 ||
    typeof given.prompt !== 'boolean' ||
    typeof given.bedtimeLock !== 'boolean'
  )
    return undefined
  return {
    dayStartHour: hour,
    prompt: given.prompt,
    bedtimeLock: given.bedtimeLock,
  }
}

type Live = { id: string; version: bigint; stored: StoredSettings }

export function createSealedSleepSettings(deps: SealedSleepSettingsDeps) {
  const now = deps.now ?? (() => Date.now())
  const newId = deps.newId ?? (() => crypto.randomUUID())
  let forgotten = false

  /** Every live settings item; the newest first (then by ID). */
  async function read(): Promise<Live[]> {
    const content = await deps.store.readAudience(deps.audienceId)
    const { missing, mismatched, unlisted } = content.problems
    if (missing.length || mismatched.length || unlisted.length)
      throw new Error('the stored sleep settings do not match their index')
    const live: Live[] = []
    for (const item of content.items) {
      if (item.kind !== SLEEP_SETTINGS_KIND || item.state !== 1) continue
      const parsed = JSON.parse(item.json) as Partial<StoredSettings>
      const value = settingsValueOf(parsed)
      if (parsed.schema !== 1 || !value || typeof parsed.updatedAt !== 'number')
        throw new Error('the stored sleep settings are not readable')
      live.push({
        id: item.id,
        version: item.version,
        stored: { schema: 1, ...value, updatedAt: parsed.updatedAt },
      })
    }
    return live.sort(
      (a, b) =>
        b.stored.updatedAt - a.stored.updatedAt ||
        (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
    )
  }

  /** Deletes the server's plaintext settings, once they are stored here. */
  async function forgetLegacy() {
    if (forgotten) return
    await deps.legacy.forget()
    forgotten = true
  }

  /**
   * Stores `value` in the newest item (a new one if there is none) and
   * removes the others (two tabs may each have added one).
   */
  async function write(value: SleepSettingsValue) {
    for (let attempt = 1; ; attempt++) {
      const live = await read()
      const newest = live.at(0)
      const others = live.slice(1)
      const stored: StoredSettings = { schema: 1, ...value, updatedAt: now() }
      try {
        await deps.store.writeItems(deps.audienceId, [
          {
            kind: SLEEP_SETTINGS_KIND,
            id: newest?.id ?? newId(),
            json: JSON.stringify(stored),
            expectedVersion: newest?.version ?? 0n,
          },
          ...others.map(
            (o): { kind: 8; id: string; expectedVersion: bigint } => ({
              kind: SLEEP_SETTINGS_KIND,
              id: o.id,
              expectedVersion: o.version,
            }),
          ),
        ])
        return
      } catch (cause) {
        if ((cause as { status?: number }).status === 409 && attempt < 3)
          continue
        throw cause
      }
    }
  }

  async function get(): Promise<SleepSettingsValue> {
    const newest = (await read()).at(0)
    if (newest) {
      // A copy made before the server's was deleted: delete it now.
      await forgetLegacy().catch(() => undefined)
      const { schema: _schema, updatedAt: _at, ...value } = newest.stored
      return value
    }
    const legacy = settingsValueOf(await deps.legacy.read())
    if (!legacy) throw new Error('the sleep settings are not readable')
    await write(legacy)
    await forgetLegacy()
    return legacy
  }

  /** Answers GET and PUT `/settings`, as apps/api/src/sleep.ts would. */
  async function request(
    method: string,
    body?: unknown,
  ): Promise<{ status: number; json?: unknown }> {
    if (method === 'GET') return { status: 200, json: await get() }
    if (method !== 'PUT') return { status: 404, json: { error: 'Not found' } }
    const value = settingsValueOf(body)
    if (!value) return { status: 400, json: { error: 'Invalid request' } }
    await write(value)
    await forgetLegacy()
    return { status: 200, json: value }
  }

  return { request }
}

export type SealedSleepSettings = ReturnType<typeof createSealedSleepSettings>
