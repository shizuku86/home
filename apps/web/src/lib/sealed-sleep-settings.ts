import { RecordRefused } from './sealed-records/record-refused'
import { createSealedSingleItem } from './sealed-records/sealed-single-item'
import type { SealedStore } from './sealed-records/sealed-store'

import { textOf } from './text/text'
import appText from '../text/app.gen'

const say = textOf(appText)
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

/** The settings as they are kept; undefined when not valid. */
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

  /** The settings, or the defaults until the user changes them. */
  async function get(): Promise<SleepSettingsValue> {
    return (await item.get()) ?? { ...defaultSleepSettings }
  }

  /** Writes the settings; refused when they are not valid. */
  async function put(input: unknown): Promise<SleepSettingsValue> {
    const value = settingsValueOf(input)
    if (!value)
      throw new RecordRefused(say('sealed-sleep-settings.record-refused'))
    await item.put(value)
    return value
  }

  return { get, put }
}

export type SealedSleepSettings = ReturnType<typeof createSealedSleepSettings>
