import { describe, expect, it } from 'vitest'

import { sleepShareOf, parseSleepShare } from '../shared-sleep'
import { marksOf, marksText, parseMarks } from './night-marks'

const instant = (local: string) => new Date(local).toISOString()

describe('marksOf', () => {
  it('marks unlocks, cut-offs and clock changes, not the rest', () => {
    const marks = marksOf([
      { kind: 'slept', at: '2026-12-12T23:00:00', by: 'button' },
      {
        kind: 'unlockAsked',
        at: '2026-12-13T00:55:00',
        readyAt: '2026-12-13T01:00:00',
        until: '2026-12-13T01:15:00',
        reason: '誰にも見せない理由',
      },
      {
        kind: 'unlocked',
        at: '2026-12-13T01:00:00',
        until: '2026-12-13T01:15:00',
      },
      { kind: 'appEnded', at: '2026-12-13T02:00:00' },
      {
        kind: 'serviceGap',
        from: '2026-12-13T03:00:00',
        to: '2026-12-13T04:00:00',
      },
      {
        kind: 'clockChanged',
        from: '2026-12-13T05:00:00',
        to: '2026-12-12T20:00:00',
      },
    ])
    expect(marks).toEqual([
      { kind: 'clockSet', at: instant('2026-12-13T05:00:00') },
      { kind: 'cutOff', at: instant('2026-12-13T03:00:00') },
      { kind: 'cutOff', at: instant('2026-12-13T02:00:00') },
      { kind: 'unlock', at: instant('2026-12-13T01:00:00'), minutes: 15 },
    ])
    // The reason is not in them.
    expect(JSON.stringify(marks)).not.toContain('理由')
    expect(marksText(marks)).toBe(
      '緊急解除 1 回（15 分）・記録が途絶えた区間あり・時計の変更あり',
    )
    expect(marksText([])).toBeUndefined()
  })

  it('reads back only well-formed marks', () => {
    const at = instant('2026-12-13T01:00:00')
    expect(
      parseMarks([
        { kind: 'unlock', at, minutes: 15 },
        { kind: 'unlock', at, minutes: -1 },
        { kind: 'cutOff', at: 'never' },
        { kind: 'other', at },
        null,
      ]),
    ).toEqual([{ kind: 'unlock', at, minutes: 15 }])
    expect(parseMarks(undefined)).toEqual([])
  })
})

describe('sharing the marks with the sleeps', () => {
  it('shares the marks only as far back as the sleeps', () => {
    const records = [
      {
        sleptAt: '2026-12-12T14:00:00.000Z',
        wokeAt: '2026-12-12T22:00:00.000Z',
      },
    ]
    const recent = { kind: 'cutOff' as const, at: '2026-12-12T15:00:00.000Z' }
    const old = { kind: 'clockSet' as const, at: '2026-12-01T15:00:00.000Z' }
    const shared = parseSleepShare(sleepShareOf(records, 5, [old, recent]))
    expect(shared?.marks).toEqual([recent])
    // No marks: the text is as before.
    expect(sleepShareOf(records, 5)).not.toContain('marks')
    expect(parseSleepShare(sleepShareOf(records, 5))?.marks).toEqual([])
  })
})
