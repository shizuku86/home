import { describe, expect, it } from 'vitest'
import { sleepAfter } from './sleep-relay'
import type { SleepRecord } from './sleep-types'

const record = (sleptAt: string | null, wokeAt: string | null) =>
  ({ id: 'r', sleptAt, wokeAt, updatedAt: 'u' }) as unknown as SleepRecord
const at = (text: string) => Date.parse(text)

describe('a press told to the phones', () => {
  it('shields at おやすみ and frees at おはよう, each at its time', () => {
    const night = record('2026-12-21T23:00:00Z', null)
    expect(sleepAfter({ kind: 'created', record: night }, false)).toEqual({
      asleep: true,
      at: at('2026-12-21T23:00:00Z'),
    })
    const morning = record('2026-12-21T23:00:00Z', '2026-12-22T07:00:00Z')
    expect(sleepAfter({ kind: 'completed', record: morning }, false)).toEqual({
      asleep: false,
      at: at('2026-12-22T07:00:00Z'),
    })
  })

  it('does the other when a press is taken back', () => {
    const night = record('2026-12-21T23:00:00Z', null)
    expect(sleepAfter({ kind: 'created', record: night }, true, 5)).toEqual({
      asleep: false,
      at: 5,
    })
    const morning = record('2026-12-21T23:00:00Z', '2026-12-22T07:00:00Z')
    expect(sleepAfter({ kind: 'completed', record: morning }, true)).toEqual({
      asleep: true,
      at: at('2026-12-21T23:00:00Z'),
    })
    // An おはよう recorded alone reopens nothing.
    const alone = record(null, '2026-12-22T07:00:00Z')
    expect(sleepAfter({ kind: 'completed', record: alone }, true)).toBe(
      undefined,
    )
  })
})
