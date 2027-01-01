import { describe, expect, it } from 'vitest'

import { memoryStore } from '../sealed-records/memory-store.testing'
import { RoutineTampered } from './routine-errors'
import { RecordRefused } from '#/lib/sealed-records/record-refused'
import { recentDays } from '../day-checks/recent-days'
import { morningOf, morningSteps, sleptOn } from './routine-morning'
import { morningPreset } from './morning-preset'
import { stepsOf } from './routine-steps'
import { createSealedRoutine } from './sealed-routine'
import type {
  ROUTINE_DAY_KIND,
  ROUTINE_KIND,
  RoutineStep,
} from './routine-types'
import { videoIdOfUrl } from './youtube'

function routineOver(
  memory = memoryStore<typeof ROUTINE_KIND | typeof ROUTINE_DAY_KIND>(),
) {
  let clock = Date.parse('2026-12-18T21:00:00Z')
  let ids = 0
  const routine = createSealedRoutine({
    store: memory.store,
    audienceId: 'a',
    now: () => clock,
    newId: () => `d${++ids}`,
  })
  return {
    memory,
    routine,
    tick: () => {
      clock += 60_000
    },
  }
}

describe('YouTube links', () => {
  it('takes the video of each kind of link, and nothing else', () => {
    for (const link of [
      'https://youtu.be/_YZZfaMGEOU',
      ' https://youtu.be/_YZZfaMGEOU?si=abc ',
      'https://www.youtube.com/watch?v=_YZZfaMGEOU&t=3',
      'https://m.youtube.com/shorts/_YZZfaMGEOU',
      'https://www.youtube-nocookie.com/embed/_YZZfaMGEOU',
      '_YZZfaMGEOU',
    ])
      expect(videoIdOfUrl(link)).toBe('_YZZfaMGEOU')
    for (const bad of [
      '',
      'https://example.com/watch?v=_YZZfaMGEOU',
      'https://youtu.be/short',
      'javascript:alert(1)',
      'https://www.youtube.com/channel/_YZZfaMGEOU',
    ])
      expect(videoIdOfUrl(bad)).toBeUndefined()
  })
})

describe('routine steps', () => {
  it('keeps steps that can be used, and refuses others', () => {
    expect(stepsOf(morningPreset())).toEqual(morningPreset())
    const check = { id: 'a', kind: 'check', label: ' 歯を磨く ' }
    expect(stepsOf([check])).toEqual([{ ...check, label: '歯を磨く' }])
    for (const bad of [
      [],
      [{ ...check, label: ' ' }],
      [{ ...check, label: 'あ'.repeat(41) }],
      [{ ...check, kind: 'run' }],
      [check, check],
      [{ id: 'v', kind: 'video', label: '体操' }],
      [
        { id: 'w1', kind: 'weight', label: '体重' },
        { id: 'w2', kind: 'weight', label: '体重' },
      ],
      Array.from({ length: 31 }, (_, i) => ({ ...check, id: `s${i}` })),
    ])
      expect(stepsOf(bad)).toBeUndefined()
  })
})

describe('sealed routine', () => {
  it('has the default steps until others are saved', async () => {
    const { routine } = routineOver()
    expect(await routine.steps()).toEqual(morningPreset())
    const mine = [{ id: 'a', kind: 'check', label: '水を飲む' }]
    await routine.saveSteps(mine)
    expect(await routine.steps()).toEqual(mine)
    await expect(routine.saveSteps([])).rejects.toBeInstanceOf(RecordRefused)
  })

  it('covers every day, or from the day kept with the steps', async () => {
    const { routine } = routineOver()
    expect(await routine.plan()).toEqual({ steps: morningPreset() })
    await routine.savePlan({ coverFrom: '2026-12-30' })
    const mine = [
      { id: 'a', kind: 'check', label: '水を飲む', seconds: 15 },
      { id: 'b', kind: 'check', label: '歯を磨く', together: true },
    ]
    await routine.saveSteps(mine)
    expect(await routine.plan()).toEqual({
      steps: mine,
      coverFrom: '2026-12-30',
    })
    await expect(
      routine.savePlan({ coverFrom: 'tomorrow' }),
    ).rejects.toBeInstanceOf(RecordRefused)
    await expect(
      routine.saveSteps([{ ...mine[0], seconds: 1.5 }]),
    ).rejects.toBeInstanceOf(RecordRefused)
  })

  it('lays out screens for steps kept before there were any', async () => {
    const { routine, memory } = routineOver()
    const keep = (value: object) =>
      memory.items.set('old', {
        kind: 12,
        version: 1n,
        state: 1,
        json: JSON.stringify({ schema: 1, updatedAt: 1, ...value }),
      })
    const steps = [{ id: 'a', kind: 'check', label: '水を飲む' }]
    keep({ steps })
    expect(await routine.plan()).toEqual({ steps: morningPreset() })
    keep({ steps: [{ id: 'face', kind: 'check', label: '顔を洗う' }] })
    expect(await routine.plan()).toEqual({ steps: morningPreset() })
    // Laid out already, though the covering was stopped once: kept.
    const timed = [{ ...steps[0], seconds: 15 }]
    keep({ steps: timed })
    expect((await routine.steps())[0]).toEqual(timed[0])
    // Saved without any time: kept too.
    await routine.saveSteps(steps)
    expect(await routine.steps()).toEqual(steps)
  })

  it('puts the preset’s later steps into steps kept before them, once', async () => {
    const { routine, memory } = routineOver()
    const plain = (id: string) => ({
      id,
      kind: 'check',
      label: id,
      seconds: 15,
    })
    const ids = async () => (await routine.steps()).map((step) => step.id)
    const keep = (steps: string[]) =>
      memory.items.set('old', {
        kind: 12,
        version: 1n,
        state: 1,
        json: JSON.stringify({
          schema: 1,
          updatedAt: 1,
          coverFrom: '2026-12-29',
          steps: steps.map(plain),
        }),
      })
    // Without the steps they follow: after the nearest one before.
    keep(['water', 'undress', 'dress'])
    expect(await ids()).toEqual([
      'water',
      'dryer',
      'undress',
      'bath-door',
      'dress',
    ])
    keep(['x'])
    expect(await ids()).toEqual(['x', 'dryer', 'bath-door'])
    // As many steps as could be kept before: still saved.
    keep(Array.from({ length: 20 }, (_, i) => `s${i}`))
    expect(await routine.saveSteps(await routine.steps())).toHaveLength(22)
    keep(['face', 'laundry', 'dress'])
    const all = ['face', 'dryer', 'laundry', 'bath-door', 'dress']
    expect(await ids()).toEqual(all)
    // Taken out, they stay out.
    const kept = (await routine.steps()).filter((step) => step.id !== 'dryer')
    await routine.saveSteps(kept)
    expect(await ids()).toEqual(['face', 'laundry', 'bath-door', 'dress'])
  })

  it('keeps each morning’s checks in one record', async () => {
    const { routine, tick, memory } = routineOver()
    await routine.mark({ day: '2026-12-19', stepId: 'dress', done: true })
    tick()
    await routine.mark({ day: '2026-12-19', stepId: 'radio-1', done: true })
    // Checking again keeps the first time.
    await routine.mark({ day: '2026-12-19', stepId: 'dress', done: true })
    expect(await routine.days()).toEqual([
      {
        id: 'd1',
        day: '2026-12-19',
        done: {
          dress: '2026-12-18T21:00:00.000Z',
          'radio-1': '2026-12-18T21:01:00.000Z',
        },
      },
    ])
    await routine.mark({ day: '2026-12-19', stepId: 'dress', done: false })
    // Taking back what is not checked writes nothing.
    await routine.mark({ day: '2026-12-20', stepId: 'dress', done: false })
    const days = await routine.days()
    expect(days).toHaveLength(1)
    expect(days[0]?.done).toEqual({ 'radio-1': '2026-12-18T21:01:00.000Z' })
    expect(memory.items.size).toBe(1)
  })

  it('checks over a morning another tab wrote first', async () => {
    const memory = memoryStore<typeof ROUTINE_KIND | typeof ROUTINE_DAY_KIND>()
    const first = routineOver(memory).routine
    const second = routineOver(memory).routine
    await second.days()
    await first.mark({ day: '2026-12-19', stepId: 'a', done: true })
    await second.mark({ day: '2026-12-19', stepId: 'b', done: true })
    const days = await first.days()
    expect(Object.keys(days[0]?.done ?? {}).sort()).toEqual(['a', 'b'])
  })

  it('uses nothing the server altered', async () => {
    const { routine, memory } = routineOver()
    await routine.mark({ day: '2026-12-19', stepId: 'a', done: true })
    memory.tamper({ missing: ['x'], mismatched: [], unlisted: [] })
    await expect(routine.days()).rejects.toBeInstanceOf(RoutineTampered)
  })
})

describe('a morning', () => {
  const steps: RoutineStep[] = [
    { id: 'wake', kind: 'wake', label: 'おはよう' },
    { id: 'water', kind: 'check', label: '水を飲む' },
    { id: 'radio-1', kind: 'check', label: '体操第一' },
    { id: 'radio-2', kind: 'check', label: '体操第二' },
    { id: 'face', kind: 'check', label: '顔を洗う' },
    { id: 'shave', kind: 'check', label: 'ひげをそる' },
    { id: 'weight', kind: 'weight', label: '体重を測る' },
    { id: 'dress', kind: 'check', label: '着替える' },
  ]
  const records = {
    steps,
    dayStartHour: 5,
    days: [
      { id: 'd', day: '2026-12-19', done: { dress: '2026-12-19T07:30:00' } },
    ],
    sleeps: [
      // A nap the day before, then the night.
      {
        id: 'n',
        sleptAt: '2026-12-18T14:00:00',
        wokeAt: '2026-12-18T14:30:00',
        nap: true,
      },
      {
        id: 's',
        sleptAt: '2026-12-18T23:00:00',
        wokeAt: '2026-12-19T06:40:00',
      },
    ],
    weights: [
      {
        id: 'w',
        day: '2026-12-19',
        kg: 62.4,
        updatedAt: '2026-12-19T07:10:00',
      },
    ],
  }

  it('is the day the sleep day began on', () => {
    expect(morningOf(new Date(2026, 11, 19, 4, 59), 5)).toBe('2026-12-18')
    expect(morningOf(new Date(2026, 11, 19, 5, 0), 5)).toBe('2026-12-19')
  })

  it('takes おはよう and the weight from their records, the rest from checks', () => {
    expect(
      morningSteps('2026-12-19', records).map((s) => [s.step.id, s.doneAt]),
    ).toEqual([
      ['wake', '2026-12-19T06:40:00'],
      ['water', undefined],
      ['radio-1', undefined],
      ['radio-2', undefined],
      ['face', undefined],
      ['shave', undefined],
      ['weight', '2026-12-19T07:10:00'],
      ['dress', '2026-12-19T07:30:00'],
    ])
    // The day before has only a nap: no おはよう.
    expect(morningSteps('2026-12-18', records)[0]?.doneAt).toBeUndefined()
  })

  it('takes おやすみ from the night begun within the day, after its waking', () => {
    // The night of the 18th began that evening: the 18th's おやすみ.
    expect(sleptOn('2026-12-18', records)).toBe('2026-12-18T23:00:00')
    // The 19th has not gone to bed yet; the night before it is not its.
    expect(sleptOn('2026-12-19', records)).toBeUndefined()
    // After midnight, still the same day's (it began at 05:00).
    const late = {
      ...records,
      sleeps: [
        ...records.sleeps,
        { id: 't', sleptAt: '2026-12-20T01:10:00', wokeAt: null },
      ],
    }
    expect(sleptOn('2026-12-19', late)).toBe('2026-12-20T01:10:00')
    // A nap is not the night.
    const nap = {
      ...records,
      sleeps: [
        ...records.sleeps,
        {
          id: 'u',
          sleptAt: '2026-12-19T13:00:00',
          wokeAt: '2026-12-19T13:20:00',
          nap: true,
        },
      ],
    }
    expect(sleptOn('2026-12-19', nap)).toBeUndefined()
  })

  it('lists the latest mornings across a month', () => {
    expect(recentDays('2027-01-02', 3)).toEqual([
      '2027-01-02',
      '2027-01-01',
      '2026-12-31',
    ])
  })
})
