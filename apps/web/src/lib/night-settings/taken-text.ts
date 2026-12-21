import type { NightSettingsTaken } from './night-settings-to-app'

import { textOf } from '../text/text'
import nightSettingsText from '../../text/night-settings.gen'

const say = textOf(nightSettingsText)
/** `2026-12-14T22:00:00` as `12月14日 22:00`. */
function localText(at: string) {
  const [date, time] = at.split('T')
  const [, month, day] = date.split('-').map(Number)
  return say('taken-text.message', { month, day, slice: time.slice(0, 5) })
}

/** When this PC takes the night settings, in words. */
export function takenText(taken: NightSettingsTaken) {
  switch (taken.kind) {
    case 'now':
      return say('taken-text.message-2')
    case 'from':
      return say('taken-text.message-3', { localText: localText(taken.at) })
    case 'none':
      return undefined
  }
}
