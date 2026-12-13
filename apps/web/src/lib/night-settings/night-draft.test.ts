import { describe, expect, it } from 'vitest'

import { draftOf, settingsOfDraft } from './night-draft'
import { defaultNightSettings, withDay } from './night-settings'

describe('the night settings form', () => {
  it('offers usual times on a day without a night, and keeps them off', () => {
    const draft = draftOf(defaultNightSettings)
    expect(draft.days[0]).toEqual({ on: false, bed: '23:00', wake: '07:00' })
    expect(settingsOfDraft(draft)).toEqual({ settings: defaultNightSettings })
  })

  it('takes the days switched on, and numbers as typed', () => {
    const draft = draftOf(defaultNightSettings)
    draft.days[5] = { on: true, bed: '01:00', wake: '09:30' }
    draft.graceMinutes = ' 30 '
    draft.phrase = '  これは十文字以上ある文です  '
    expect(settingsOfDraft(draft)).toEqual({
      settings: {
        ...defaultNightSettings,
        days: withDay(defaultNightSettings.days, 5, {
          bed: '01:00',
          wake: '09:30',
        }),
        graceMinutes: 30,
        phrase: 'これは十文字以上ある文です',
      },
    })
  })

  it('says what is wrong', () => {
    const draft = draftOf(defaultNightSettings)
    draft.waitMinutes = ''
    expect(settingsOfDraft(draft)).toEqual({
      problem: '緊急解除の待ち時間は 1〜60 分にしてください。',
    })
    const noTime = draftOf(defaultNightSettings)
    noTime.days[0] = { on: true, bed: '', wake: '07:00' }
    expect(settingsOfDraft(noTime)).toEqual({
      problem: '制限する曜日には、寝る時刻と起きる時刻を入れてください。',
    })
  })
})
