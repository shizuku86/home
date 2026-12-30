import { describe, expect, it } from 'vitest'

import { memoryStore } from '../sealed-records/memory-store.testing'
import { createSealedReadings } from '../reading/sealed-readings'
import { createSealedWalks } from '../walk/sealed-walks'
import { SpanTampered } from './sealed-spans'
import type { SpanKind } from './span-types'
import { isOpen, minutesOf, spanPeriod } from './spans'

const minutes = (n: number) => n * 60_000
const noon = new Date(2026, 11, 29, 12).getTime()

function spansOver(memory = memoryStore<SpanKind>(), name = 'w') {
  let clock = noon
  let ids = 0
  const spans = createSealedWalks({
    store: memory.store,
    audienceId: 'a',
    now: () => clock,
    newId: () => `${name}${++ids}`,
  })
  return { memory, spans, pass: (n: number) => (clock += minutes(n)) }
}

describe('sealed spans', () => {
  it('sets out, comes back, and lists the latest first', async () => {
    const { spans, pass } = spansOver()
    const first = await spans.start()
    expect(first.endedAt).toBeNull()
    pass(45)
    const back = await spans.end(first.id)
    expect(minutesOf(back)).toBe(45)
    // Back already: the time said first stays.
    pass(5)
    expect(await spans.end(first.id)).toEqual(back)
    const second = await spans.start()
    expect((await spans.list()).map((w) => w.id)).toEqual([second.id, first.id])
  })

  it('is one span, set out on two devices', async () => {
    const memory = memoryStore<SpanKind>()
    const here = spansOver(memory, 'here')
    const there = spansOver(memory, 'there')
    const out = await here.spans.start()
    expect((await there.spans.start()).id).toBe(out.id)
    expect(await here.spans.list()).toHaveLength(1)
  })

  it('a span forgotten does not stop the next, and is corrected', async () => {
    const { spans, pass } = spansOver()
    const forgotten = await spans.start()
    pass(13 * 60)
    expect(isOpen(forgotten, noon + minutes(13 * 60))).toBe(false)
    const next = await spans.start()
    expect(next.id).not.toBe(forgotten.id)
    const fixed = await spans.save(
      { startedAt: noon, endedAt: noon + minutes(30) },
      forgotten,
    )
    expect(minutesOf(fixed)).toBe(30)
    await expect(
      spans.save({ startedAt: noon, endedAt: null }, forgotten),
    ).rejects.toThrow('別の画面で')
    await expect(spans.remove(forgotten)).rejects.toThrow('別の画面で')
    await spans.remove(fixed)
    expect((await spans.list()).map((w) => w.id)).toEqual([next.id])
    await expect(spans.end(fixed.id)).rejects.toThrow('見つかりません')
  })

  it('does not make a second one being walked by correcting an old one', async () => {
    const { spans, pass } = spansOver()
    const forgotten = await spans.start()
    pass(13 * 60)
    const out = await spans.start()
    pass(60)
    const startedAt = noon + minutes(12 * 60)
    await expect(
      spans.save({ startedAt, endedAt: null }, forgotten),
    ).rejects.toThrow('ほかに散歩中')
    // The one being walked is corrected all the same.
    await spans.save({ startedAt, endedAt: null }, out)
    const endedAt = startedAt + minutes(20)
    await spans.save({ startedAt, endedAt }, forgotten)
  })

  it('refuses times that cannot be', async () => {
    const { spans } = spansOver()
    const save = (startedAt: number, endedAt: number | null) =>
      spans.save({ startedAt, endedAt })
    await expect(save(noon + 1, null)).rejects.toThrow('まだ来ていない')
    await expect(save(noon - 5, noon + 5)).rejects.toThrow('まだ来ていない')
    await expect(save(noon - 5, noon - 5)).rejects.toThrow('出発より後')
    await expect(save(noon - minutes(721), noon)).rejects.toThrow('12時間')
    expect(await spans.list()).toEqual([])
  })

  it('keeps the hold made for reading, apart from the walks', async () => {
    const { memory, spans } = spansOver()
    const readings = createSealedReadings({
      store: memory.store,
      audienceId: 'a',
      now: () => noon,
      newId: () => 'r1',
    })
    const begun = await readings.start(42)
    expect(begun.hold).toBe(42)
    // Going on elsewhere: that one, with its own hold.
    expect((await readings.start(43)).hold).toBe(42)
    const fixed = await readings.save(
      { startedAt: noon - minutes(20), endedAt: noon - minutes(5) },
      begun,
    )
    expect(fixed.hold).toBe(42)
    expect(await readings.list()).toEqual([fixed])
    expect(await spans.list()).toEqual([])
  })

  it('refuses records that do not match their signed index', async () => {
    const { spans, memory } = spansOver()
    memory.tamper({ missing: ['x'], mismatched: [], unlisted: [] })
    await expect(spans.list()).rejects.toBeInstanceOf(SpanTampered)
  })
})

describe('spanPeriod', () => {
  it('adds up the days, each beginning at the hour set', () => {
    const span = (day: number, hour: number, length: number | null) => {
      const startedAt = new Date(2026, 11, day, hour).getTime()
      return {
        id: `${day}-${hour}`,
        startedAt,
        endedAt: length === null ? null : startedAt + minutes(length),
        updatedAt: 0,
      }
    }
    const spans = [
      span(29, 2, 20), // still the 28th
      span(28, 10, 30),
      span(23, 4, 60), // the 22nd: too early
      span(23, 9, null),
    ]
    expect(spanPeriod(spans, 7, '2026-12-29', 5)).toEqual({
      count: 3,
      days: 2,
      minutes: 50,
    })
  })
})
