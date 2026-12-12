import { describe, expect, it } from 'vitest'

import { appSleepState } from './app-sleep-state'

describe('appSleepState', () => {
  it('hands over the newest record with its times in ms', () => {
    expect(
      appSleepState('u1', {
        id: 'r1',
        sleptAt: '2026-12-12T14:00:00.000Z',
        wokeAt: null,
      }),
    ).toEqual({
      user: 'u1',
      record: { id: 'r1', sleptAt: Date.UTC(2026, 11, 12, 14), wokeAt: null },
    })
  })

  it('says there is no record, and drops a time it cannot read', () => {
    expect(appSleepState('u1', undefined)).toEqual({ user: 'u1', record: null })
    expect(
      appSleepState('u1', { id: 'r1', sleptAt: 'nonsense', wokeAt: null })
        .record,
    ).toEqual({ id: 'r1', sleptAt: null, wokeAt: null })
  })
})
