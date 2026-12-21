import { useEffect, useState } from 'react'
import type { NightMark } from '#/lib/night-events/night-marks'
import { sleepCall, sleepRoute } from '#/lib/sleep/sleep-route'
import type { SleepInput } from '#/lib/sleep/sleep-types'

/**
 * This user's recent sleep records and the marks of their night's events,
 * read again on each `revision`; not read at all when `skip` (someone
 * else's records are shown).
 */
export function useOwnSleeps(revision: number, skip: boolean) {
  const [records, setRecords] = useState<SleepInput[]>()
  const [marks, setMarks] = useState<NightMark[]>()
  const [failed, setFailed] = useState(false)
  const where = sleepRoute.useStatus()

  useEffect(() => {
    if (skip) return
    let current = true
    sleepCall((engine) =>
      Promise.all([
        engine.sleeps.list({ limit: 100, offset: 0 }),
        engine.nightMarks(),
      ]),
    )
      .then(([loaded, loadedMarks]) => {
        if (current) {
          setRecords(loaded)
          setMarks(loadedMarks)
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
  return { records, marks, failed }
}
