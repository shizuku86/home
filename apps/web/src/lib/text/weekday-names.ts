import commonText from '../../text/common.gen'
import { textOf } from './text'

const say = textOf(commonText)

/** The days of the week by name, Sunday first (as Date.getDay counts). */
export const weekdayNames = () => say('weekdays').split(' ')

/** The days of the week by name, Monday first. */
export function weekdayNamesFromMonday() {
  const [sunday, ...rest] = weekdayNames()
  return [...rest, sunday]
}
