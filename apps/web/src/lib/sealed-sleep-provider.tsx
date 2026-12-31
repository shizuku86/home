import { useCallback, useEffect } from 'react'
import type { Store } from '@shizuku86/e2ee'

import { authClient } from './auth-client'
import { createSealedNightEvents } from './night-events/sealed-night-events'
import { createSealedNightSettings } from './night-settings/sealed-night-settings'
import { createSealedSleep } from './sealed-sleep'
import { createSealedSleepSettings } from './sealed-sleep-settings'
import { useSealedSpace } from './sealed-space/use-sealed-space'
import { sleepRoute } from './sleep/sleep-route'
import { invalidateSleep } from './sleep/sleep-today'
import type { SleepEngine } from './sleep/sleep-types'
import { createSealedCleaning } from './cleaning/sealed-cleaning'
import { createSealedReadings } from './reading/sealed-readings'
import { createSealedRoutine } from './routine/sealed-routine'
import { createSealedWalks } from './walk/sealed-walks'
import { createSealedWeights } from './weight/sealed-weights'

// The health records (sleep, its settings, the weights, the walks, the reading, the morning routine, the cleaning), kept encrypted
// (docs/e2ee-design.md stage 6) and opened with the user's keys. Pages
// reach them through `sleepRoute` (`sleepCall`).

export function SealedSleepProvider({
  children,
}: {
  children: React.ReactNode
}) {
  const userId = authClient.useSession().data?.user.id
  const build = useCallback((store: Store, audienceId: string): SleepEngine => {
    const events = createSealedNightEvents({ store, audienceId })
    return {
      sleeps: createSealedSleep({ store, audienceId }),
      settings: createSealedSleepSettings({ store, audienceId }),
      nightEvents: events.record,
      nightMarks: events.marks,
      nightSettings: createSealedNightSettings({ store, audienceId }),
      weights: createSealedWeights({ store, audienceId }),
      walks: createSealedWalks({ store, audienceId }),
      readings: createSealedReadings({ store, audienceId }),
      routine: createSealedRoutine({ store, audienceId }),
      cleaning: createSealedCleaning({ store, audienceId }),
    }
  }, [])
  const engine = useSealedSpace({ space: 'sleep', route: sleepRoute, build })
  // The keys just opened (or closed): the prompt and the pages read the
  // records again.
  useEffect(() => {
    if (userId) invalidateSleep(userId)
  }, [userId, engine])
  return children
}
