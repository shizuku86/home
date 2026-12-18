import { useCallback, useEffect, useState } from 'react'

import { sleepRoute } from '#/lib/sleep/sleep-route'
import type { SleepEngine } from '#/lib/sleep/sleep-types'

const unreadable = '記録を読み込めませんでした。一覧を更新してください。'

/**
 * Health records of the space open now (the weights, the morning routine),
 * and the changes to them with what each said. What was read is kept with
 * the part of the engine it was read from: when another account's opens,
 * it is dropped at once and read from that one, and a change goes only to
 * the part its records came from.
 *
 * Pass `pick`, `load` and `refusal` defined outside the component, so they
 * do not change between renders.
 */
export function useHealthRecords<TSource extends object, TData>({
  pick,
  load,
  refusal,
}: {
  pick: (engine: SleepEngine) => TSource
  load: (source: TSource) => Promise<TData>
  /** The message of a refusal to show as it is; undefined for others. */
  refusal: (cause: unknown) => string | undefined
}) {
  // Re-renders when the open engine changes (another account's, too).
  sleepRoute.useStatus()
  const engine = sleepRoute.current()
  const source = engine && pick(engine)
  const [loaded, setLoaded] = useState<{ from: TSource; data: TData }>()
  // What is running and what was said belong to the part they came from:
  // after a switch to another account, the last one's are not shown.
  const [busyFrom, setBusyFrom] = useState<TSource>()
  const [said, setSaid] = useState<{
    from: TSource
    error: string
    notice: string
  }>()
  const data = source && loaded?.from === source ? loaded.data : undefined
  const busy = !!source && busyFrom === source
  const shown = source && said?.from === source ? said : undefined
  const error = shown?.error ?? ''
  const notice = shown?.notice ?? ''

  useEffect(() => {
    if (!source) return
    let current = true
    load(source)
      .then((read) => {
        if (current) setLoaded({ from: source, data: read })
      })
      .catch(() => {
        if (current) setSaid({ from: source, error: unreadable, notice: '' })
      })
    return () => {
      current = false
    }
  }, [source, load])

  /** Runs `work` on `from`, the page busy meanwhile. */
  const run = useCallback(async (from: TSource, work: () => Promise<void>) => {
    setBusyFrom(from)
    setSaid(undefined)
    try {
      await work()
      return true
    } finally {
      setBusyFrom((running) => (running === from ? undefined : running))
    }
  }, [])

  /**
   * Makes one change to the records shown and reads them again: true once
   * done. Nothing is changed while they are not shown.
   */
  const change = useCallback(
    (
      action: (from: TSource) => Promise<unknown>,
      messages: { done?: string; failed: string },
    ) => {
      const from = loaded?.from
      if (!from || from !== source) return Promise.resolve(false)
      return run(from, async () => {
        try {
          await action(from)
        } catch (cause) {
          setSaid({
            from,
            error: refusal(cause) ?? messages.failed,
            notice: '',
          })
          throw cause
        }
        if (messages.done) setSaid({ from, error: '', notice: messages.done })
        const read = await load(from).catch(() => undefined)
        if (read !== undefined) setLoaded({ from, data: read })
      }).catch(() => false)
    },
    [run, loaded, source, load, refusal],
  )

  /** Reads the records of the engine open now again. */
  const reload = useCallback(async () => {
    if (!source) return false
    return run(source, async () => {
      try {
        setLoaded({ from: source, data: await load(source) })
      } catch {
        setSaid({ from: source, error: unreadable, notice: '' })
      }
    })
  }, [run, source, load])

  return { data, busy, error, notice, change, reload }
}
