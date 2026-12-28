import { textOf } from '#/lib/text/text'
import morningText from '#/text/morning.gen'

const say = textOf(morningText)

/** `15秒`, `3分`, `2分05秒`. */
export function secondsText(seconds: number) {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  if (!m) return say('time.seconds', { s })
  return s
    ? say('time.both', { m, s: String(s).padStart(2, '0') })
    : say('time.minutes', { m })
}
