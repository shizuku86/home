import { expect, it } from 'vitest'

import { consultKinds } from './consult-kinds'
import { consultRecordsText } from './consult-records'
import type { ConsultSources } from './consult-records'

const now = new Date(2026, 11, 27, 12)
const at = (day: number, hour: number) =>
  new Date(2026, 11, day, hour).toISOString()

const meal = (recordedOn: string, more: object = {}) => ({
  id: recordedOn,
  photos: [],
  content: '味噌汁\nおかわり',
  amount: 300,
  recordedOn,
  createdAt: '',
  updatedAt: '',
  ...more,
})

const sources = {
  food: {
    list: async (kind: string) =>
      kind === 'meals'
        ? [
            meal('2026-12-27', {
              items: [
                {
                  itemId: null,
                  name: '納豆',
                  quantity: 50,
                  unit: 'g',
                  price: 40,
                  nutrients: { energy: 92, protein: 8.25 },
                },
                {
                  itemId: null,
                  name: 'ご飯',
                  quantity: 150,
                  unit: 'g',
                  price: null,
                  nutrients: { energy: 234 },
                },
              ],
            }),
            meal('2026-12-21'),
            meal('2026-12-20', { content: '期間の外' }),
          ]
        : [
            meal('2026-12-25', {
              content: 'カレー',
              recipe: '秘伝のレシピ',
              timesEaten: 3,
            }),
          ],
  },
  health: {
    weights: {
      list: async () => [
        { id: 'w', day: '2026-12-26', kg: 62.4, updatedAt: '' },
      ],
    },
    sleeps: {
      list: async () => [
        { sleptAt: at(26, 23), wokeAt: at(27, 6), nap: false },
        { sleptAt: at(25, 13), wokeAt: at(25, 14), nap: true },
        { sleptAt: null, wokeAt: at(24, 7), nap: false },
        { sleptAt: at(1, 23), wokeAt: at(2, 6), nap: false },
      ],
    },
    routine: {
      steps: async () => [
        { id: 'wake', kind: 'wake', label: 'おはよう' },
        { id: 'a', kind: 'check', label: '歯みがき' },
        { id: 'b', kind: 'video', label: '体操' },
      ],
      days: async () => [
        { id: 'd', day: '2026-12-27', done: { a: at(27, 7), gone: at(27, 7) } },
      ],
    },
    cleaning: { chores: async () => [], days: async () => [] },
  },
} as unknown as ConsultSources

it('is empty when no kind is chosen', async () => {
  expect(
    await consultRecordsText(sources, { kinds: new Set(), days: 7 }, now),
  ).toBe('')
})

it('has the kinds chosen only, of the period only', async () => {
  const text = await consultRecordsText(
    sources,
    { kinds: new Set(['meals']), days: 7 },
    now,
  )
  expect(text).toBe(
    [
      '記録の期間: 2026-12-21 〜 2026-12-27',
      '',
      '【食事】',
      '2026-12-27: 納豆 50g、ご飯 150g 味噌汁 おかわり / 300円 / エネルギー 326kcal、タンパク質 8.3g',
      '2026-12-21: 味噌汁 おかわり / 300円',
    ].join('\n'),
  )
})

it('writes every kind, without the recipes', async () => {
  const text = await consultRecordsText(
    sources,
    { kinds: new Set(consultKinds), days: 7 },
    now,
  )
  expect(text).toContain('2026-12-25: カレー / 300円 / 食べた回数 3回')
  expect(text).not.toContain('秘伝')
  expect(text).toContain('2026-12-26: 62.40 kg')
  expect(text).toContain(
    '2026-12-26 23:00 に寝て 2026-12-27 06:00 に起きた（7時間00分）',
  )
  expect(text).toMatch(/14:00 に起きた（1時間00分） \/ 昼寝/)
  expect(text).toContain('2026-12-24 07:00 に起きた（寝た時刻の記録なし）')
  expect(text).not.toContain('2026-12-02')
  expect(text).toContain('2026-12-27: 済み: 歯みがき / 済んでいない: 体操')
  expect(text).toContain('【掃除】\nこの期間の記録はありません。')
})
