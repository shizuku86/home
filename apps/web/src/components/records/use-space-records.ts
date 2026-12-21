import { useCallback, useEffect, useState } from 'react'

import { ended, saying, started, stateOf } from './source-states'
import type { SourceStates } from './source-states'
import { RecordRefused } from '#/lib/sealed-records/record-refused'
import type { SpaceRoute } from '#/lib/sealed-space/space-route'

import { textOf } from '#/lib/text/text'
import recordsText from '#/text/records.gen'

const say = textOf(recordsText)
const unreadable = () => say('use-space-records.unreadable')

/**
 * Records of a space open now (the weights, the morning routine, the
 * ひとりごと posts), and the changes to them with what each said. What was read is kept with
 * the part of the engine it was read from: when another account's opens,
 * it is dropped at once and read from that one, and a change goes only to
 * the part its records came from.
 *
 * A refusal (`RecordRefused`) is shown in its own words; any other failure
 * with the message given. Pass `pick` and `load` defined outside the
 * component, so they
 * do not change between renders.
 */
export function useSpaceRecords<TEngine, TSource extends object, TData>({
  route,
  pick,
  load,
}: {
  route: SpaceRoute<TEngine>
  pick: (engine: TEngine) => TSource
  load: (source: TSource) => Promise<TData>
}) {
  // Re-renders when the open engine changes (another account's, too).
  route.useStatus()
  const engine = route.current()
  const source = engine && pick(engine)
  const [loaded, setLoaded] = useState<{ from: TSource; data: TData }>()
  // What is running and what was said, for each part apart: after a
  // switch to another account, the last one's are not shown, and coming
  // back shows its own (source-states.ts).
  const [states, setStates] = useState<SourceStates<TSource>>(() => new Map())
  const data = source && loaded?.from === source ? loaded.data : undefined
  const { running, error, notice } = stateOf(states, source)
  const busy = running > 0

  useEffect(() => {
    if (!source) return
    let current = true
    load(source)
      .then((read) => {
        if (current) setLoaded({ from: source, data: read })
      })
      .catch(() => {
        if (current)
          setStates((now) => saying(now, source, { error: unreadable() }))
      })
    return () => {
      current = false
    }
  }, [source, load])

  /** Runs `work` on `from`, the page busy meanwhile. */
  const run = useCallback(async (from: TSource, work: () => Promise<void>) => {
    setStates((now) => started(now, from))
    try {
      await work()
      return true
    } finally {
      setStates((now) => ended(now, from))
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
          setStates((now) =>
            saying(now, from, {
              error:
                cause instanceof RecordRefused
                  ? cause.message
                  : messages.failed,
            }),
          )
          throw cause
        }
        const done = messages.done
        if (done) setStates((now) => saying(now, from, { notice: done }))
        const read = await load(from).catch(() => undefined)
        if (read !== undefined) setLoaded({ from, data: read })
      }).catch(() => false)
    },
    [run, loaded, source, load],
  )

  /** Reads the records of the engine open now again. */
  const reload = useCallback(async () => {
    if (!source) return false
    return run(source, async () => {
      try {
        setLoaded({ from: source, data: await load(source) })
      } catch {
        setStates((now) => saying(now, source, { error: unreadable() }))
      }
    })
  }, [run, source, load])

  return { data, busy, error, notice, change, reload }
}
