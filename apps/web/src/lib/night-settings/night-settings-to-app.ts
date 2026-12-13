import type { AppBridge } from '../app-bridge'
import { sleepRoute } from '../sleep/sleep-route'

/**
 * When the PC takes the settings handed over: `now`, from a local time
 * (`YYYY-MM-DDTHH:MM:SS`, a change that eases the restriction waits a
 * day), or `none` when no settings are saved yet or the records are not
 * open.
 */
export type NightSettingsTaken =
  { kind: 'now' } | { kind: 'from'; at: string } | { kind: 'none' }

const localTime = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/

/**
 * Hands the saved night settings to the Windows app
 * (docs/windows-app-design.md 4). The same settings again keep the time an
 * easing change waits for, so this runs every minute. Rejects with the
 * app's words when it refused or could not reach its service.
 */
export async function handNightSettings(
  bridge: AppBridge,
): Promise<NightSettingsTaken> {
  const engine = sleepRoute.current()
  if (!engine) return { kind: 'none' }
  const settings = await engine.nightSettings.get()
  if (!settings) return { kind: 'none' }
  const from = await bridge.invoke('night_settings_changed', { settings })
  return typeof from === 'string' && localTime.test(from)
    ? { kind: 'from', at: from }
    : { kind: 'now' }
}
