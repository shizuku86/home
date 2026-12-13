import { inputClassName } from '#/components/auth-card'
import { chimeSoundLabels, chimeSounds } from '#/lib/clock/alarm'
import type { ChimeSound } from '#/lib/clock/alarm'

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
        音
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
        スヌーズ
        <select
          className={inputClassName}
          value={snoozeMinutes}
          onChange={(event) => onSnooze(Number(event.target.value))}
        >
          {snoozes.map((minutes) => (
            <option key={minutes} value={minutes}>
              {minutes}分
            </option>
          ))}
        </select>
      </label>
    </div>
  )
}
