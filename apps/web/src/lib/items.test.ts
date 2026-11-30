import { describe, expect, it } from 'vitest'
import { changedFields, localDateTime } from './items'
import type { ItemInput } from './items'

const original: ItemInput = {
  name: '牛乳',
  category: '食品',
  notes: null,
  startedAt: '2026-10-26T00:00:00.000Z',
  lifetimeDays: 3,
  expiresAt: null,
  reminderLeadDays: 1,
  status: 'active',
}
describe('item editing', () => {
  it('sends only changed fields so a name edit preserves acknowledgement', () => {
    expect(changedFields(original, { ...original, name: '低脂肪乳' })).toEqual({
      name: '低脂肪乳',
    })
    expect(changedFields(original, original)).toEqual({})
  })
  it('includes cleared optional fields and changed schedule fields', () => {
    expect(
      changedFields(original, {
        ...original,
        startedAt: null,
        lifetimeDays: null,
        status: 'consumed',
      }),
    ).toEqual({ startedAt: null, lifetimeDays: null, status: 'consumed' })
  })
  it('round trips timestamps through local inputs without losing precision', () => {
    const instant = '2026-10-26T00:01:23.456Z'
    expect(new Date(localDateTime(instant)).toISOString()).toBe(instant)
    expect(localDateTime(null)).toBe('')
  })
})
