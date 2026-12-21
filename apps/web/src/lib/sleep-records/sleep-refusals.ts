import { textOf } from '../text/text'
import sleepRecordsText from '../../text/sleep-records.gen'

const say = textOf(sleepRecordsText)

// What the sleep records refuse, as the pages say it.

export const invalidTimes = () => say('sleep-refusals.invalid-times')
export const notFound = () => say('sleep-refusals.not-found')
export const changed = () => say('sleep-refusals.changed')
export const notOneNight = () => say('sleep-refusals.not-one-night')
