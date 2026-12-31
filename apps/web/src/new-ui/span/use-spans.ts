import { useCallback, useEffect, useRef } from 'react'

import { useHealthRecords } from '#/components/records/use-health-records'
import { changeSignal } from '#/lib/change-signal'
import { useNow } from '#/lib/clock/use-now'
import { morningOf } from '#/lib/routine/routine-morning'
import { sleepRoute } from '#/lib/sleep/sleep-route'
import type { SleepEngine } from '#/lib/sleep/sleep-types'
import type { SealedSpans, SpanTimes } from '#/lib/span/sealed-spans'
import type { Span } from '#/lib/span/span-types'
import { dayOfSpan, isOpen } from '#/lib/span/spans'
import type { SpanWords } from './span-words'

const pick = (engine: SleepEngine) => engine

/** One kind of span: where its records are, and what it is called. */
export interface SpanSource {
  of: (engine: SleepEngine) => SealedSpans
  load: (
    engine: SleepEngine,
  ) => Promise<{ spans: Span[]; dayStartHour: number }>
  say: SpanWords
}

export const spanSource = (
  of: SpanSource['of'],
  say: SpanWords,
): SpanSource => ({
  of,
  say,
  load: async (engine) => {
    const [spans, settings] = await Promise.all([
      of(engine).list(),
      engine.settings.get(),
    ])
    return { spans, dayStartHour: settings.dayStartHour }
  },
})

// One was begun, ended or changed: another part of the page may show it.
const { listen, tell } = changeSignal()

/** The spans of a kind, the one going on and today's, and their changes. */
export function useSpans({ of, load, say }: SpanSource) {
  const status = sleepRoute.useStatus()
  const { data, busy, change, reload, ...said } = useHealthRecords({
    pick,
    load,
  })
  const now = useNow('second')
  // Come back to: another device may have begun one, or ended it.
  const again = useRef(() => {})
  again.current = () => {
    if (!busy) void reload()
  }
  const readAgain = useCallback(() => again.current(), [])
  useEffect(() => listen(readAgain), [readAgain])
  useEffect(() => {
    const shown = () => {
      if (document.visibilityState === 'visible') readAgain()
    }
    document.addEventListener('visibilitychange', shown)
    return () => document.removeEventListener('visibilitychange', shown)
  }, [readAgain])

  const write = async (
    work: (engine: SleepEngine) => Promise<unknown>,
    messages: { done?: string; failed: string },
  ) => {
    const done = await change(work, messages)
    if (done) tell(readAgain)
    return done
  }

  const day = data && morningOf(new Date(now), data.dayStartHour)
  return {
    ...said,
    say,
    /** Said under the timer. */
    note: undefined as string | undefined,
    status,
    now,
    busy,
    readAgain,
    write,
    records: data && {
      ...data,
      day: day!,
      out: data.spans.find((span) => isOpen(span, now)),
      today: data.spans.filter(
        (span) => dayOfSpan(span, data.dayStartHour) === day,
      ),
    },
    start: () =>
      write((engine) => of(engine).start(), { failed: say('failed') }),
    end: (span: Span) =>
      write((engine) => of(engine).end(span.id), { failed: say('failed') }),
    save: (times: SpanTimes, seen?: Span) =>
      write((engine) => of(engine).save(times, seen), {
        done: say('saved'),
        failed: say('failed'),
      }),
    remove: (seen: Span) =>
      write((engine) => of(engine).remove(seen), {
        done: say('deleted'),
        failed: say('delete-failed'),
      }),
  }
}

export type Spans = ReturnType<typeof useSpans>
