import { defaultSleepSettings } from '../sealed-sleep-settings'
import { sleepRequest } from './sleep-route'
import type { SleepSettings } from './sleep-types'

/**
 * Settings as given, or nothing that closes the app when they are not
 * readable: a person is never locked out by a broken answer.
 */
function settingsOf(value: unknown): SleepSettings {
  const given = (value ?? {}) as Partial<Record<keyof SleepSettings, unknown>>
  const hour = given.dayStartHour
  if (
    typeof hour !== 'number' ||
    !Number.isInteger(hour) ||
    hour < 0 ||
    hour > 23 ||
    typeof given.prompt !== 'boolean'
  )
    return { ...defaultSleepSettings, prompt: false, bedtimeLock: false }
  return {
    dayStartHour: hour,
    prompt: given.prompt,
    bedtimeLock: given.bedtimeLock === true,
  }
}

export async function loadSleepSettings() {
  return settingsOf(await sleepRequest<unknown>('/settings'))
}

/** Writes the settings (see `saveSleepSettings`, which shows them too). */
export async function putSleepSettings(settings: SleepSettings) {
  await sleepRequest<SleepSettings>('/settings', {
    method: 'PUT',
    body: JSON.stringify(settings),
  })
}
