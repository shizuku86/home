import { useCallback, useEffect, useState } from 'react'

import { sleepRoute } from '#/lib/sleep/sleep-route'
import { WeightRefused } from '#/lib/weight/weight-errors'
import type { SealedWeights } from '#/lib/weight/sealed-weights'
import type { WeightRecord } from '#/lib/weight/weight-types'

/** The message a failed change shows: the refusal, or a general one. */
const failureOf = (cause: unknown, failed: string) =>
  cause instanceof WeightRefused ? cause.message : failed

/**
 * The weight records of the signed-in user, read when the health records
 * open, and the changes to them with what each said.
 */
export function useWeights() {
  const [records, setRecords] = useState<WeightRecord[]>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const where = sleepRoute.useStatus()

  const read = useCallback(async () => {
    const weights = (await sleepRoute.open()).weights
    setRecords(await weights.list())
  }, [])

  useEffect(() => {
    let current = true
    sleepRoute
      .open()
      .then((engine) => engine.weights.list())
      .then((loaded) => {
        if (current) setRecords(loaded)
      })
      .catch(() => {
        if (current) {
          setRecords([])
          setError('記録を読み込めませんでした。一覧を更新してください。')
        }
      })
    return () => {
      current = false
    }
  }, [where])

  /** Runs one change and reads the list again: true once done. */
  const change = useCallback(
    async (
      action: (weights: SealedWeights) => Promise<unknown>,
      messages: { done: string; failed: string },
    ) => {
      setBusy(true)
      setError('')
      setNotice('')
      try {
        await action((await sleepRoute.open()).weights)
        setNotice(messages.done)
        await read().catch(() => undefined)
        return true
      } catch (cause) {
        setError(failureOf(cause, messages.failed))
        return false
      } finally {
        setBusy(false)
      }
    },
    [read],
  )

  const reload = useCallback(async () => {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await read()
    } catch {
      setError('記録を読み込めませんでした。一覧を更新してください。')
    } finally {
      setBusy(false)
    }
  }, [read])

  return { records, busy, error, notice, change, reload }
}
