import { describe, expect, it } from 'vitest'

import { calendarSearchOf, daysShown, stepped } from './calendar-view'
import { healthRecordsOf, mealRecordsOf } from './life-records'
import type { HealthSources } from './life-records'
import { itemsOn, placed, recordItem, segmentsOn } from './timeline'

const iso = (local: string) => new Date(local).toISOString()
const now = new Date('2026-12-27T09:00')

const none: HealthSources = {
  sleeps: [],
  dayStartHour: 5,
  steps: [
    { id: 'water', kind: 'check', label: '水を飲む' },
    { id: 'face', kind: 'check', label: '顔を洗う' },
  ],
  days: [],
  chores: [],
  cleaned: [],
  weights: [],
}
const night = (id: string, sleptAt: string | null, wokeAt: string | null) => ({
  id,
  sleptAt: sleptAt && iso(sleptAt),
  wokeAt: wokeAt && iso(wokeAt),
})

describe('sleeps on the calendar', () => {
  it('spans the clock times slept, cut at midnight on each day', () => {
    const records = healthRecordsOf(
      {
        ...none,
        sleeps: [night('a', '2026-12-25T23:30', '2026-12-26T07:10')],
      },
      now,
    )
    expect(records).toMatchObject([
      {
        kind: 'sleep',
        start: '2026-12-25T23:30',
        end: '2026-12-26T07:10',
        minutes: 460,
        ongoing: false,
      },
    ])
    const items = records.map(recordItem)
    expect(segmentsOn(items, '2026-12-25')).toMatchObject([
      { from: 1410, to: 1440 },
    ])
    expect(segmentsOn(items, '2026-12-26')).toMatchObject([
      { from: 0, to: 430 },
    ])
    expect(itemsOn(items, '2026-12-27')).toEqual([])
  })

  it('goes on until now only for the latest, begun within a day', () => {
    const of = (...sleeps: HealthSources['sleeps']) =>
      healthRecordsOf({ ...none, sleeps }, now)
    expect(of(night('a', '2026-12-27T01:00', null))).toMatchObject([
      { ongoing: true, end: '2026-12-27T09:00', minutes: 480 },
    ])
    expect(of(night('a', '2026-12-26T08:59', null))).toMatchObject([
      { ongoing: false, missing: 'end', end: '2026-12-26T08:59' },
    ])
    expect(
      of(
        night('b', '2026-12-27T01:00', '2026-12-27T08:00'),
        night('a', '2026-12-26T23:00', null),
      )[1],
    ).toMatchObject({ ongoing: false, missing: 'end' })
    expect(of(night('a', null, '2026-12-27T07:00'))).toMatchObject([
      { missing: 'start', start: '2026-12-27T07:00' },
    ])
  })

  it('is over as the day begins when it ends at midnight', () => {
    const items = healthRecordsOf(
      {
        ...none,
        sleeps: [night('a', '2026-12-25T22:00', '2026-12-26T00:00')],
      },
      now,
    ).map(recordItem)
    expect(itemsOn(items, '2026-12-25')).toHaveLength(1)
    expect(itemsOn(items, '2026-12-26')).toHaveLength(0)
  })
})

describe('checks on the calendar', () => {
  const checked = (done: Record<string, string>) =>
    healthRecordsOf(
      {
        ...none,
        days: [
          {
            id: 'd',
            day: '2026-12-26',
            done: Object.fromEntries(
              Object.entries(done).map(([id, at]) => [id, iso(at)]),
            ),
          },
        ],
      },
      now,
    )

  it('joins those close together, and names ones since removed as such', () => {
    expect(
      checked({
        face: '2026-12-26T07:20',
        water: '2026-12-26T07:00',
        gone: '2026-12-26T12:00',
      }),
    ).toMatchObject([
      {
        start: '2026-12-26T07:00',
        end: '2026-12-26T07:20',
        items: [{ label: '水を飲む' }, { label: '顔を洗う' }],
      },
      { start: '2026-12-26T12:00', items: [{ label: undefined }] },
    ])
  })

  it('tells the evening from the morning, and leaves out the screens', () => {
    expect(
      checked({
        'screen:water': '2026-12-26T07:01',
        'morning:done': '2026-12-26T07:30',
        'evening:teeth': '2026-12-26T22:10',
        water: '2026-12-26T07:00',
      }),
    ).toMatchObject([
      { kind: 'routine', items: [{ label: '水を飲む' }] },
      {
        kind: 'evening',
        start: '2026-12-26T22:10',
        items: [{ label: '歯を磨く' }],
      },
    ])
  })

  it('keeps the time after midnight, but only the day of a later check', () => {
    // 01:00 is still the 26th's sleep day (05:00 to 05:00).
    expect(checked({ water: '2026-12-27T01:00' })).toMatchObject([
      { start: '2026-12-27T01:00' },
    ])
    expect(checked({ water: '2026-12-27T08:00' })).toMatchObject([
      { start: '2026-12-26', end: '2026-12-26' },
    ])
  })
})

it('keeps the day of a meal and a weight', () => {
  expect(
    healthRecordsOf(
      {
        ...none,
        weights: [{ id: 'w', day: '2026-12-26', kg: 62.4, updatedAt: '' }],
      },
      now,
    ),
  ).toMatchObject([{ kind: 'weight', start: '2026-12-26', kg: 62.4 }])
  expect(
    mealRecordsOf([
      {
        id: 'm',
        photos: [],
        content: 'カレー',
        amount: 800,
        recordedOn: '2026-12-26',
        createdAt: '',
        updatedAt: '',
      },
    ]),
  ).toMatchObject([{ kind: 'meal', start: '2026-12-26', text: 'カレー' }])
})

describe('placing', () => {
  const at = (from: number, to: number) => ({
    item: recordItem({
      kind: 'weight',
      key: `${from}`,
      start: '',
      end: '',
      kg: 1,
    }),
    from,
    to,
  })
  const lanes = (...segments: ReturnType<typeof at>[]) =>
    placed(segments, 30).map(({ from, to, lane, lanes: of }) => [
      from,
      to,
      lane,
      of,
    ])

  it('puts what overlaps side by side, and nothing else', () => {
    expect(lanes(at(0, 100), at(50, 200), at(100, 150), at(200, 300))).toEqual([
      [0, 100, 0, 2],
      [50, 200, 1, 2],
      [100, 150, 0, 2],
      [200, 300, 0, 1],
    ])
  })

  it('counts the height drawn, up from midnight', () => {
    expect(lanes(at(0, 0), at(20, 60), at(1435, 1440))).toEqual([
      [0, 30, 0, 2],
      [20, 60, 1, 2],
      [1410, 1440, 0, 1],
    ])
  })
})

describe('views', () => {
  it('shows the days of each', () => {
    expect(daysShown('month', '2026-12-26')).toHaveLength(42)
    expect(daysShown('month', '2026-12-26')[0]).toBe('2026-11-29')
    const week = daysShown('week', '2026-12-31')
    expect([week[0], week[6]]).toEqual(['2026-12-27', '2027-01-02'])
    expect(daysShown('list', '2026-02-14').at(-1)).toBe('2026-02-28')
  })

  it('steps by its own length', () => {
    expect(stepped('week', '2026-12-31', 1, '2026-12-27')).toBe('2027-01-07')
    expect(stepped('day', '2027-01-01', -1, '2026-12-27')).toBe('2026-12-31')
    expect(stepped('month', '2026-12-31', 1, '2026-12-27')).toBe('2027-01-01')
    // Back in today's month, today is chosen.
    expect(stepped('list', '2027-01-01', -1, '2026-12-27')).toBe('2026-12-27')
  })

  it('takes only what the address may hold', () => {
    expect(calendarSearchOf({ view: 'week', day: '2026-12-26' })).toEqual({
      view: 'week',
      day: '2026-12-26',
    })
    expect(calendarSearchOf({ view: 'decade', day: '2026-02-30' })).toEqual({})
  })
})
