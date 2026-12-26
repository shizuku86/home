import { describe, expect, it } from 'vitest'

import {
  draftOn,
  endsBefore,
  fieldsOfDraft,
  movedStart,
  movedStartTime,
} from '#/new-ui/calendar/event-draft'
import { memoryStore } from '../sealed-records/memory-store.testing'
import { RecordRefused } from '../sealed-records/record-refused'
import { addMonths, dayNumber, weekdayOf } from './calendar-days'
import type {
  CALENDAR_EVENT_KIND,
  CalendarEvent,
  EventFields,
} from './calendar-types'
import { CalendarTampered } from './calendar-tampered'
import { eventFieldsOf } from './event-fields'
import { occurrencesIn } from './occurrences'
import { createSealedCalendar } from './sealed-calendar'

const base: EventFields = {
  title: '歯医者',
  allDay: false,
  start: '2026-12-26T10:00',
  end: '2026-12-26T11:00',
  location: '',
  memo: '',
  repeat: 'none',
  until: null,
}

const eventOf = (fields: Partial<EventFields>, id = 'e1'): CalendarEvent => ({
  id,
  ...base,
  ...fields,
  createdAt: '2026-12-26T00:00:00.000Z',
  updatedAt: '2026-12-26T00:00:00.000Z',
})

const startsIn = (event: CalendarEvent, from: string, to: string) =>
  occurrencesIn([event], from, to).map((o) => o.start)

describe('days', () => {
  it('counts days and refuses ones that are not', () => {
    expect(dayNumber('1970-01-02')).toBe(1)
    expect(dayNumber('2026-02-30')).toBeUndefined()
    expect(dayNumber('2026-1-01')).toBeUndefined()
    expect(weekdayOf('2026-12-26')).toBe(6)
    expect(addMonths('2026-12-26', 1)).toBe('2027-01-01')
    expect(addMonths('2026-01-15', -1)).toBe('2025-12-01')
  })
})

describe('event fields', () => {
  it('keeps what is right, trimmed', () => {
    expect(eventFieldsOf({ ...base, title: ' 歯医者 ' })).toEqual(base)
  })

  it('refuses no title, an end before the start, and mixed kinds of time', () => {
    expect(eventFieldsOf({ ...base, title: '  ' })).toBeUndefined()
    expect(eventFieldsOf({ ...base, end: '2026-12-26T09:59' })).toBeUndefined()
    expect(
      eventFieldsOf({ ...base, allDay: true, end: '2026-12-26' }),
    ).toBeUndefined()
    expect(
      eventFieldsOf({ ...base, start: '2026-12-26T24:00' }),
    ).toBeUndefined()
  })

  it('ends repeating only when it repeats, and not before it starts', () => {
    expect(eventFieldsOf({ ...base, until: '2027-01-01' })?.until).toBeNull()
    expect(
      eventFieldsOf({ ...base, repeat: 'daily', until: '2026-12-25' }),
    ).toBeUndefined()
    expect(
      eventFieldsOf({ ...base, repeat: 'daily', until: '2026-12-26' })?.until,
    ).toBe('2026-12-26')
  })
})

describe('occurrences', () => {
  it('finds a single event only on its day', () => {
    const event = eventOf({})
    expect(startsIn(event, '2026-12-01', '2026-12-31')).toEqual([
      '2026-12-26T10:00',
    ])
    expect(startsIn(event, '2027-01-01', '2027-01-31')).toEqual([])
  })

  it('repeats daily and weekly up to the last day', () => {
    const daily = eventOf({ repeat: 'daily', until: '2026-12-28' })
    expect(startsIn(daily, '2026-12-01', '2027-01-31')).toEqual([
      '2026-12-26T10:00',
      '2026-12-27T10:00',
      '2026-12-28T10:00',
    ])
    const weekly = eventOf({ repeat: 'weekly' })
    expect(startsIn(weekly, '2027-01-01', '2027-01-14')).toEqual([
      '2027-01-02T10:00',
      '2027-01-09T10:00',
    ])
  })

  it('skips months without the day, and 29 February in other years', () => {
    const monthly = eventOf({
      allDay: true,
      start: '2027-01-31',
      end: '2027-01-31',
      repeat: 'monthly',
    })
    expect(startsIn(monthly, '2027-01-01', '2027-05-31')).toEqual([
      '2027-01-31',
      '2027-03-31',
      '2027-05-31',
    ])
    const yearly = eventOf({
      allDay: true,
      start: '2028-02-29',
      end: '2028-02-29',
      repeat: 'yearly',
    })
    expect(startsIn(yearly, '2028-01-01', '2032-12-31')).toEqual([
      '2028-02-29',
      '2032-02-29',
    ])
  })

  it('counts from the days asked for, not from the first time', () => {
    const monthly = eventOf({
      allDay: true,
      start: '2020-01-15',
      end: '2020-01-15',
      repeat: 'monthly',
    })
    expect(startsIn(monthly, '2026-12-01', '2026-12-31')).toEqual([
      '2026-12-15',
    ])
    const yearly = eventOf({
      allDay: true,
      start: '2020-12-31',
      end: '2021-01-01',
      repeat: 'yearly',
    })
    // The one of 2025 goes over into 2026.
    expect(startsIn(yearly, '2026-01-01', '2026-01-31')).toEqual(['2025-12-31'])
  })

  it('finds an event that started before the days but goes over them', () => {
    const trip = eventOf({
      allDay: true,
      start: '2026-12-30',
      end: '2027-01-02',
    })
    expect(occurrencesIn([trip], '2027-01-01', '2027-01-31')).toHaveLength(1)
    const night = eventOf({
      start: '2026-12-31T23:00',
      end: '2027-01-01T01:00',
      repeat: 'daily',
    })
    expect(startsIn(night, '2027-01-03', '2027-01-03')).toEqual([
      '2027-01-02T23:00',
      '2027-01-03T23:00',
    ])
  })

  it('puts all-day events before timed ones of the day', () => {
    const timed = eventOf({ title: 'b', start: '2026-12-26T08:00' }, 'a')
    const allDay = eventOf(
      { title: 'a', allDay: true, start: '2026-12-26', end: '2026-12-26' },
      'b',
    )
    expect(
      occurrencesIn([timed, allDay], '2026-12-26', '2026-12-26').map(
        (o) => o.event.id,
      ),
    ).toEqual(['b', 'a'])
  })
})

describe('event draft', () => {
  it('moves the end with the start, keeping the length', () => {
    const draft = { ...draftOn('2026-12-26'), endDate: '2026-12-27' }
    expect(movedStart(draft, '2026-12-30').endDate).toBe('2026-12-31')
    const late = movedStartTime(draftOn('2026-12-26'), '23:30')
    expect([late.endDate, late.endTime]).toEqual(['2026-12-27', '00:30'])
  })

  it('says when the end is before the start, and keeps nothing then', () => {
    const draft = { ...draftOn('2026-12-26'), title: 'x', endTime: '09:00' }
    expect(endsBefore(draft)).toBe(true)
    expect(fieldsOfDraft(draft)).toBeUndefined()
    expect(fieldsOfDraft({ ...draft, allDay: true })?.end).toBe('2026-12-26')
  })
})

describe('sealed calendar', () => {
  function calendarOver(memory = memoryStore<typeof CALENDAR_EVENT_KIND>()) {
    let clock = Date.parse('2026-12-26T09:00:00Z')
    const calendar = createSealedCalendar({
      store: memory.store,
      audienceId: 'a',
      now: () => clock,
    })
    return {
      memory,
      calendar,
      tick: () => {
        clock += 1000
      },
    }
  }

  it('adds once, rewrites and deletes', async () => {
    const { calendar, tick } = calendarOver()
    const added = await calendar.add('e1', base)
    expect(await calendar.add('e1', { ...base, title: '別' })).toEqual(added)
    tick()
    const changed = await calendar.update(added, { ...base, title: '眼科' })
    expect((await calendar.list()).map((e) => e.title)).toEqual(['眼科'])
    await expect(calendar.update(added, base)).rejects.toBeInstanceOf(
      RecordRefused,
    )
    await calendar.remove(changed)
    expect(await calendar.list()).toEqual([])
  })

  it('refuses fields that cannot be kept', async () => {
    const { calendar } = calendarOver()
    await expect(
      calendar.add('e1', { ...base, title: '' }),
    ).rejects.toBeInstanceOf(RecordRefused)
  })

  it('does not use an event it did not write', async () => {
    const { memory, calendar } = calendarOver()
    await calendar.add('e1', base)
    const item = memory.items.get('e1')
    if (item) item.json = item.json.replace('"schema":1', '"schema":2')
    await expect(calendar.list()).rejects.toBeInstanceOf(CalendarTampered)
  })
})
