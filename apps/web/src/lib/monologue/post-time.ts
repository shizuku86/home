import monologueText from '../../text/monologue.gen'
import { textOf } from '../text/text'
import { weekdayNames } from '../text/weekday-names'

const say = textOf(monologueText)

/**
 * When a post was written, as the page shows it: `12月21日（日）18:40`,
 * with the year when it is not this year's.
 */
export function postTimeText(iso: string, now = new Date()) {
  const at = new Date(iso)
  const parts = {
    year: at.getFullYear(),
    month: at.getMonth() + 1,
    day: at.getDate(),
    weekday: weekdayNames()[at.getDay()],
    time: `${at.getHours()}:${String(at.getMinutes()).padStart(2, '0')}`,
  }
  return at.getFullYear() === now.getFullYear()
    ? say('time.date', parts)
    : say('time.date-with-year', parts)
}
