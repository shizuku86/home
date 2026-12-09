import { describe, expect, it, vi } from 'vitest'

import { changeShelfSettings } from '../sealed-library/change-shelf-settings'
import { shelfSettingsChange } from '../sealed-library/shelf-settings-change'
import { defaultShelfSettings, shelfSettingsOf } from './shelf-settings'
import { shelfViewOf } from '../../../../shared/list-view'

const table = { sort: 'title', group: 'series', layout: 'table' } as const

describe('shelf settings', () => {
  it('reads what is valid and leaves out the rest', () => {
    expect(shelfSettingsOf(undefined)).toEqual(defaultShelfSettings)
    expect(
      shelfSettingsOf({
        ratedOnly: true,
        view: { books: table, magazines: { sort: 'nope' } },
      }),
    ).toEqual({ ratedOnly: true, view: { books: table } })
    expect(shelfSettingsOf({ ratedOnly: 'yes' }).ratedOnly).toBe(false)
  })

  it('never opens a shelf by what only its owner has', () => {
    expect(shelfViewOf({ books: { ...table, sort: 'updated' } })).toEqual({})
  })

  it('keeps each account apart, and writes nothing unchanged', () => {
    const vault = {
      schema: 1,
      shelfSettings: { me: { ratedOnly: true, view: {} } },
    }
    const next = shelfSettingsChange('work', {
      ratedOnly: false,
      view: { magazines: table },
    })(structuredClone(vault))
    expect(next).toMatchObject({
      shelfSettings: {
        me: { ratedOnly: true, view: {} },
        work: { ratedOnly: false, view: { magazines: table } },
      },
    })
    expect(
      shelfSettingsChange('me', { ratedOnly: true, view: {} })(vault),
    ).toBeUndefined()
  })
})

describe('changeShelfSettings', () => {
  const run = async (persona: string, ratedOnly: boolean, was: boolean) => {
    const steps: string[] = []
    await changeShelfSettings({
      persona,
      user: 'me',
      settings: { ratedOnly, view: {} },
      current: { ratedOnly: was, view: {} },
      sync: vi.fn(async (options) => {
        steps.push(options ? `sync ${JSON.stringify(options)}` : 'sync')
      }),
      save: async () => {
        steps.push('save')
      },
    })
    return steps
  }

  it('takes the unrated books off before saving', async () => {
    expect(await run('me', true, false)).toEqual([
      'sync {"shelf":{"me":{"ratedOnly":true,"view":{}}}}',
      'save',
    ])
    expect(await run('work', true, false)).toEqual([
      'sync {"shelf":{"work":{"ratedOnly":true,"view":{}}},"required":"work"}',
      'save',
    ])
  })

  it('saves anything else first', async () => {
    expect(await run('me', false, true)).toEqual(['save', 'sync'])
  })

  it('saves nothing when the shelves cannot be written', async () => {
    const save = vi.fn()
    await expect(
      changeShelfSettings({
        persona: 'me',
        user: 'me',
        settings: { ratedOnly: true, view: {} },
        current: defaultShelfSettings,
        sync: async () => {
          throw new Error('offline')
        },
        save,
      }),
    ).rejects.toThrow('offline')
    expect(save).not.toHaveBeenCalled()
  })
})
