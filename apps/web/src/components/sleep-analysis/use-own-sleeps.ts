import { useEffect, useState } from 'react'
import { sleepRequest, sleepRoute } from '#/lib/sleep/sleep-route'
import type { SleepInput } from '#/lib/sleep/sleep-types'

/**
 * This user's recent sleep records, read again on each `revision`; not
 * read at all when `skip` (someone else's records are shown).
 */
export function useOwnSleeps(revision: number, skip: boolean) {
  const [records, setRecords] = useState<SleepInput[]>()
  const [failed, setFailed] = useState(false)
  const where = sleepRoute.useStatus()

  useEffect(() => {
    if (skip) return
    let current = true
    sleepRequest<SleepInput[]>('?limit=100')
      .then((loaded) => {
        if (current) {
          setRecords(loaded)
          setFailed(false)
        }
      })
      .catch(() => {
        if (current) setFailed(true)
      })
    return () => {
      current = false
    }
  }, [revision, skip, where])
  return { records, failed }
}
