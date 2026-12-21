import { spaceCall } from '../sealed-space/space-call'
import { SpaceRoute } from '../sealed-space/space-route'
import type { SleepEngine } from './sleep-types'

import { textOf } from '../text/text'
import sleepText from '../../text/sleep.gen'

const say = textOf(sleepText)
/** Opened by the SealedSleepProvider; everything here goes through it. */
export const sleepRoute = new SpaceRoute<SleepEngine>({
  get locked() {
    return say('sleep-route.locked')
  },
  get notOpened() {
    return say('sleep-route.not-opened')
  },
})

/** Runs `work` on the health records open now (see `spaceCall`). */
export const sleepCall = <T>(work: (engine: SleepEngine) => Promise<T>) =>
  spaceCall(sleepRoute, work)
