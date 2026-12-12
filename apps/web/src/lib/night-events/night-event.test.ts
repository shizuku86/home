import { describe, expect, it } from 'vitest'

import { appPendingOf } from './app-pending'
import { nightEventOf, recordedNightEventOf } from './night-event'

const id = '0b7a5a8e-6a43-4b2c-9d2e-3f1c2a4b5c6d'

describe('nightEventOf', () => {
  it('takes each kind in the app’s shape, and nothing more', () => {
    expect(
      nightEventOf({
        kind: 'slept',
        at: '2026-12-13T00:30:00',
        by: 'button',
        extra: 1,
      }),
    ).toEqual({ kind: 'slept', at: '2026-12-13T00:30:00', by: 'button' })
    expect(
      nightEventOf({
        kind: 'clockChanged',
        from: '2026-12-13T01:00:00.123456789',
        to: '2026-12-12T20:00:00',
      }),
    ).toEqual({
      kind: 'clockChanged',
      from: '2026-12-13T01:00:00.123456789',
      to: '2026-12-12T20:00:00',
    })
    expect(
      nightEventOf({
        kind: 'unlockAsked',
        at: '2026-12-13T01:00:00',
        readyAt: '2026-12-13T01:05:00',
        until: '2026-12-13T01:20:00',
      }),
    ).toMatchObject({ reason: null })
  })

  it('refuses what is not', () => {
    expect(nightEventOf({ kind: 'woke' })).toBeUndefined()
    expect(
      nightEventOf({ kind: 'woke', at: '2026-12-13 07:00' }),
    ).toBeUndefined()
    expect(
      nightEventOf({ kind: 'toString', at: '2026-12-13T07:00:00' }),
    ).toBeUndefined()
    expect(
      nightEventOf({ kind: 'slept', at: '2026-12-13T00:30:00', by: 'phone' }),
    ).toBeUndefined()
    expect(
      nightEventOf({
        kind: 'unlockAsked',
        at: '2026-12-13T01:00:00',
        readyAt: '2026-12-13T01:05:00',
        until: '2026-12-13T01:20:00',
        reason: 'あ'.repeat(667),
      }),
    ).toBeUndefined()
    expect(nightEventOf(null)).toBeUndefined()
  })

  it('takes a recorded event only with a UUID id', () => {
    const event = { kind: 'woke', at: '2026-12-13T07:00:00' }
    expect(recordedNightEventOf({ id, event })).toEqual({ id, event })
    expect(recordedNightEventOf({ id: 'pc-1', event })).toBeUndefined()
  })
})

describe('appPendingOf', () => {
  it('leaves out events not in the app’s shape', () => {
    expect(
      appPendingOf({
        events: [
          { id, event: { kind: 'woke', at: '2026-12-13T07:00:00' } },
          { id, event: { kind: 'unknown' } },
        ],
        checked: [id],
      }),
    ).toEqual({
      events: [{ id, event: { kind: 'woke', at: '2026-12-13T07:00:00' } }],
      checked: [id],
    })
  })

  it('refuses an answer that is not the app’s', () => {
    expect(appPendingOf(undefined)).toBeUndefined()
    expect(appPendingOf({ events: [] })).toBeUndefined()
    expect(appPendingOf({ events: [], checked: [1] })).toBeUndefined()
    expect(
      appPendingOf({ events: [], checked: Array(501).fill(id) }),
    ).toBeUndefined()
  })
})
