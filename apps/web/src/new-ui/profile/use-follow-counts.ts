import { useEffect, useState } from 'react'

import { listPeople } from '#/lib/follows/follows-api'
import type { Acting } from '#/lib/follows/follows-api'
import { followCounts } from './follow-counts'

/**
 * The follow counts of the account acted as; undefined while read or if
 * the list could not be read (the counts are then not shown).
 */
export function useFollowCounts(acting: Acting, ready: boolean) {
  const [counts, setCounts] = useState<{
    of: Acting
    value: ReturnType<typeof followCounts>
  }>()
  useEffect(() => {
    if (!ready) return
    let current = true
    listPeople(acting)
      .then((people) => {
        if (current) setCounts({ of: acting, value: followCounts(people) })
      })
      .catch(() => undefined)
    return () => {
      current = false
    }
  }, [acting, ready])
  // Another account's counts are never shown for this one.
  return ready && counts && counts.of === acting ? counts.value : undefined
}
