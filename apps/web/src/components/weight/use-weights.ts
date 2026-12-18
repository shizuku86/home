import { useCallback, useEffect, useState } from 'react'

import { sleepRoute } from '#/lib/sleep/sleep-route'
import { WeightRefused } from '#/lib/weight/weight-errors'
import type { SealedWeights } from '#/lib/weight/sealed-weights'
import type { WeightRecord } from '#/lib/weight/weight-types'

/** The message a failed change shows: the refusal, or a general one. */
const failureOf = (cause: unknown, failed: string) =>
  cause instanceof WeightRefused ? cause.message : failed

const unreadable = '記録を読み込めませんでした。一覧を更新してください。'

/**
 * The weight records of the records open now, and the changes to them with
 * what each said. The records are kept with the engine they were read
 * from: when another account's opens, they are dropped at once and read
 * from it, and a change goes only to the engine its records came from.
 */
export function useWeights() {
  // Re-renders when the open engine changes (another account's, too).
  sleepRoute.useStatus()
  const weights = sleepRoute.current()?.weights
  const [loaded, setLoaded] = useState<{
    from: SealedWeights
    records: WeightRecord[]
  }>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const records =
    weights && loaded?.from === weights ? loaded.records : undefined

  useEffect(() => {
    setError('')
    setNotice('')
    if (!weights) return
    let current = true
    weights
      .list()
      .then((list) => {
        if (current) setLoaded({ from: weights, records: list })
      })
      .catch(() => {
        if (!current) return
        setLoaded({ from: weights, records: [] })
        setError(unreadable)
      })
    return () => {
      current = false
    }
  }, [weights])

  /** Runs `work` on the records shown, the page busy meanwhile. */
  const run = useCallback(
    async (work: (from: SealedWeights) => Promise<void>) => {
      const from = loaded?.from
      if (!from || from !== weights) return false
      setBusy(true)
      setError('')
      setNotice('')
      try {
        await work(from)
        return true
      } finally {
        setBusy(false)
      }
    },
    [loaded, weights],
  )

  /** Makes one change and reads the list again: true once done. */
  const change = useCallback(
    (
      action: (weights: SealedWeights) => Promise<unknown>,
      messages: { done: string; failed: string },
    ) =>
      run(async (from) => {
        try {
          await action(from)
        } catch (cause) {
          setError(failureOf(cause, messages.failed))
          throw cause
        }
        setNotice(messages.done)
        const list = await from.list().catch(() => undefined)
        if (list) setLoaded({ from, records: list })
      }).catch(() => false),
    [run],
  )

  /** Reads the list again. */
  const reload = useCallback(
    () =>
      run(async (from) => {
        try {
          setLoaded({ from, records: await from.list() })
        } catch {
          setError(unreadable)
        }
      }),
    [run],
  )

  return { records, busy, error, notice, change, reload }
}
