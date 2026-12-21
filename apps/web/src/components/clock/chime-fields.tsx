import { inputClassName } from '#/components/auth-card'
import { chimeSoundLabels, chimeSounds } from '#/lib/clock/alarm'
import type { ChimeSound } from '#/lib/clock/alarm'

import { textOf } from '#/lib/text/text'
import clockText from '#/text/clock.gen'

const say = textOf(clockText)
const snoozes = [1, 3, 5, 10, 15, 30]

/** The sound and the snooze of an alarm or the wake alarm. */
export function ChimeFields({
  sound,
  snoozeMinutes,
  onSound,
  onSnooze,
}: {
  sound: ChimeSound
  snoozeMinutes: number
  onSound: (sound: ChimeSound) => void
  onSnooze: (minutes: number) => void
}) {
  return (
    <div className="flex flex-wrap gap-4">
      <label className="grid gap-1 text-sm">
        {say('chime-fields.label')}
        <select
          className={inputClassName}
          value={sound}
          onChange={(event) => onSound(event.target.value as ChimeSound)}
        >
          {chimeSounds.map((option) => (
            <option key={option} value={option}>
              {chimeSoundLabels[option]}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1 text-sm">
        {say('chime-fields.label-2')}
        <select
          className={inputClassName}
          value={snoozeMinutes}
          onChange={(event) => onSnooze(Number(event.target.value))}
        >
          {snoozes.map((minutes) => (
            <option key={minutes} value={minutes}>
              {say('chime-fields.option', { minutes })}
            </option>
          ))}
        </select>
      </label>
    </div>
  )
}
