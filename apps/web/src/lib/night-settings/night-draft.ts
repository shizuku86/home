import { dayNames, nightSettingsProblem } from './night-settings'
import type { NightSettings } from './night-settings'

import { textOf } from '../text/text'
import nightSettingsText from '../../text/night-settings.gen'

const say = textOf(nightSettingsText)
// The night settings as the form holds them while they are edited: a day
// switched off keeps its times, and a number may be empty while typed.

export interface NightDayDraft {
  on: boolean
  bed: string
  wake: string
}

export interface NightDraft {
  days: NightDayDraft[]
  graceMinutes: string
  waitMinutes: string
  unlockMinutes: string
  phrase: string
}

/** The times a day starts with when it has none. */
const usualTimes = { bed: '23:00', wake: '07:00' }

export function draftOf(settings: NightSettings): NightDraft {
  return {
    days: dayNames().map((_, index) => {
      const times = settings.days[index]
      return times ? { on: true, ...times } : { on: false, ...usualTimes }
    }),
    graceMinutes: String(settings.graceMinutes),
    waitMinutes: String(settings.waitMinutes),
    unlockMinutes: String(settings.unlockMinutes),
    phrase: settings.phrase,
  }
}

function minutes(text: string) {
  return /^\d+$/.test(text.trim()) ? Number(text.trim()) : Number.NaN
}

/** The settings to save, or what is wrong with the draft. */
export function settingsOfDraft(
  draft: NightDraft,
): { settings: NightSettings } | { problem: string } {
  if (draft.days.some((day) => day.on && (!day.bed || !day.wake)))
    return {
      problem: say('night-draft.problem'),
    }
  const settings: NightSettings = {
    days: draft.days.map((day) =>
      day.on ? { bed: day.bed, wake: day.wake } : null,
    ),
    graceMinutes: minutes(draft.graceMinutes),
    waitMinutes: minutes(draft.waitMinutes),
    unlockMinutes: minutes(draft.unlockMinutes),
    phrase: draft.phrase.trim(),
  }
  const problem = nightSettingsProblem(settings)
  return problem ? { problem } : { settings }
}
