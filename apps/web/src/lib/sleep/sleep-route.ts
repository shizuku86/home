import { spaceCall } from '../sealed-space/space-call'
import { SpaceRoute } from '../sealed-space/space-route'
import type { SleepEngine } from './sleep-types'

/** Opened by the SealedSleepProvider; everything here goes through it. */
export const sleepRoute = new SpaceRoute<SleepEngine>({
  locked: 'パスワードを入力すると、健康の記録を表示できます。',
  notOpened: '健康の記録を開けませんでした。ページを再読み込みしてください。',
})

/** Runs `work` on the health records open now (see `spaceCall`). */
export const sleepCall = <T>(work: (engine: SleepEngine) => Promise<T>) =>
  spaceCall(sleepRoute, work)
