import { useCallback } from 'react'
import type { Store } from '@shizuku86/e2ee'

import { useSealedSpace } from '../sealed-space/use-sealed-space'
import { calendarRoute } from './calendar-route'
import { createSealedCalendar } from './sealed-calendar'

// The calendar's events, kept encrypted and opened with the user's keys.

export function SealedCalendarProvider({
  children,
}: {
  children: React.ReactNode
}) {
  const build = useCallback(
    (store: Store, audienceId: string) =>
      createSealedCalendar({ store, audienceId }),
    [],
  )
  useSealedSpace({ space: 'calendar', route: calendarRoute, build })
  return children
}
