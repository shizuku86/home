import { useState } from 'react'

import { authClient } from '#/lib/auth-client'
import { holdFor, releaseControlOf } from '#/lib/control/control-store'
import type { Span } from '#/lib/span/span-types'
import { isOpen } from '#/lib/span/spans'
import { wordsOf } from '../span/span-words'
import { spanSource, useSpans } from '../span/use-spans'
import type { Spans } from '../span/use-spans'

import { textOf } from '#/lib/text/text'
import readingText from '#/text/reading.gen'

const say = textOf(readingText)
const readings = spanSource((engine) => engine.readings, wordsOf(readingText))

/**
 * 読書 (docs/reading.md): as 散歩, with the devices held (制御) from 本を読む
 * to 読み終わった. Only the hold made for the reading is freed: one made by
 * hand, before or meanwhile, stays.
 */
export function useReadings(): Spans {
  const user = authClient.useSession().data?.user.id
  const spans = useSpans(readings)
  const [freeing, setFreeing] = useState(false)
  const [freeError, setFreeError] = useState('')

  /** Frees the hold of a reading that no longer goes on. */
  const free = async (seen?: Span) => {
    if (!user || seen?.hold === undefined) return
    setFreeing(true)
    try {
      await releaseControlOf(user, seen.hold)
    } catch {
      setFreeError(say('free-failed'))
    } finally {
      setFreeing(false)
    }
  }
  const begin = async (engine: Parameters<typeof readings.of>[0]) => {
    if (!user) throw new Error('signed out')
    const known = await engine.readings.list()
    // Begun on another device: that one, with the hold it has.
    if (known.some((one) => isOpen(one, Date.now()))) return
    const hold = await holdFor(user, (at) =>
      known.some((one) => one.hold === at),
    )
    // The devices are not left held with no reading to end.
    const undo = async () => {
      if (hold !== undefined)
        await releaseControlOf(user, hold).catch(() => undefined)
    }
    try {
      const begun = await engine.readings.start(hold)
      if (begun.hold !== hold) await undo()
    } catch (cause) {
      await undo()
      throw cause
    }
  }

  return {
    ...spans,
    note: say('note'),
    busy: spans.busy || freeing,
    error: spans.error || freeError,
    start: () => {
      setFreeError('')
      return spans.write(begin, { failed: say('failed') })
    },
    end: async (span) => {
      setFreeError('')
      const done = await spans.end(span)
      if (done) await free(span)
      return done
    },
    save: async (times, seen) => {
      setFreeError('')
      const done = await spans.save(times, seen)
      if (done && !isOpen(times, Date.now())) await free(seen)
      return done
    },
    remove: async (seen) => {
      setFreeError('')
      const done = await spans.remove(seen)
      if (done) await free(seen)
      return done
    },
  }
}
