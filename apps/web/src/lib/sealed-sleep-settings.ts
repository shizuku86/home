import { createSealedSingleItem } from './sealed-records/sealed-single-item'
import type { SealedStore } from './sealed-records/sealed-store'

// The sleep settings in encrypted storage (docs/e2ee-design.md 5.1.6): one
// item, of kind `sleepSettings`, in the sleep records' audience; the
// defaults until the user changes them.

export const SLEEP_SETTINGS_KIND = 8

export interface SleepSettingsValue {
  dayStartHour: number
  /** Nothing else can be used until the day's sleep is recorded. */
  prompt: boolean
  /** After おやすみ, nothing else can be used until おはよう. */
  bedtimeLock: boolean
}

export const defaultSleepSettings: SleepSettingsValue = {
  dayStartHour: 5,
  prompt: true,
  bedtimeLock: false,
}

/** The parts of the encrypted store the settings use. */
export type SettingsStore = SealedStore<typeof SLEEP_SETTINGS_KIND>

export interface SealedSleepSettingsDeps {
  store: SettingsStore
  audienceId: string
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

export function createSealedSleepSettings(deps: SealedSleepSettingsDeps) {
  const item = createSealedSingleItem({
    ...deps,
    kind: SLEEP_SETTINGS_KIND,
    valueOf: settingsValueOf,
    name: 'sleep settings',
  })

  async function get(): Promise<SleepSettingsValue> {
    return (await item.get()) ?? { ...defaultSleepSettings }
  }

  /** Answers GET and PUT `/settings`. */
  async function request(
    method: string,
    body?: unknown,
  ): Promise<{ status: number; json?: unknown }> {
    if (method === 'GET') return { status: 200, json: await get() }
    if (method !== 'PUT') return { status: 404, json: { error: 'Not found' } }
    const value = settingsValueOf(body)
    if (!value) return { status: 400, json: { error: 'Invalid request' } }
    await item.put(value)
    return { status: 200, json: value }
  }

  return { request }
}

export type SealedSleepSettings = ReturnType<typeof createSealedSleepSettings>
