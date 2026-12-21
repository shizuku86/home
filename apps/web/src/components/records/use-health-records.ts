import { useSpaceRecords } from './use-space-records'
import { sleepRoute } from '#/lib/sleep/sleep-route'
import type { SleepEngine } from '#/lib/sleep/sleep-types'

/**
 * Health records of the space open now (the weights, the morning routine,
 * the cleaning): `useSpaceRecords` on the health records' space. Pass
 * `pick`, `load` and `refusal` defined outside the component.
 */
export function useHealthRecords<TSource extends object, TData>(options: {
  pick: (engine: SleepEngine) => TSource
  load: (source: TSource) => Promise<TData>
  refusal: (cause: unknown) => string | undefined
}) {
  return useSpaceRecords({ route: sleepRoute, ...options })
}
