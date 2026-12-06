import { describe, expect, it } from 'vitest'

import { ShownToError, changeShownTo } from './shown-to'
import type { BookView } from './sealed-books'
import type { SyncOptions } from './sealed-library'

const work = '11111111-1111-4111-8111-111111111111'
const home = '22222222-2222-4222-8222-222222222222'

function harness(fail: { sync?: boolean; save?: boolean } = {}) {
  const steps: string[] = []
  const book = { id: 'b', shownTo: [work, home] } as unknown as BookView
  return {
    steps,
    sync: async (options?: SyncOptions) => {
      const shelf = options?.books
        ? options.books([book]).at(0)?.shownTo.join(',')
        : 'stored'
      steps.push(`sync ${shelf}`)
      if (fail.sync && options?.books) throw new Error('offline')
    },
    save: async (shownTo: string[]) => {
      steps.push(`save ${shownTo.join(',')}`)
      if (fail.save) throw new Error('refused')
      return shownTo
    },
  }
}

describe('showing a book on an added account', () => {
  it('takes it off the shelf before saving it as hidden', async () => {
    const h = harness()
    await changeShownTo({
      bookId: 'b',
      current: [work, home],
      persona: work,
      show: false,
      sync: h.sync,
      save: h.save,
    })
    expect(h.steps).toEqual([`sync ${home}`, `save ${home}`, 'sync stored'])
  })

  it('saves nothing when the shelf could not be written', async () => {
    const h = harness({ sync: true })
    await expect(
      changeShownTo({
        bookId: 'b',
        current: [work, home],
        persona: work,
        show: false,
        sync: h.sync,
        save: h.save,
      }),
    ).rejects.toEqual(new ShownToError('shelf'))
    expect(h.steps).toEqual([`sync ${home}`])
  })

  it('puts the shelf back as stored when the save fails', async () => {
    const h = harness({ save: true })
    await expect(
      changeShownTo({
        bookId: 'b',
        current: [work, home],
        persona: work,
        show: false,
        sync: h.sync,
        save: h.save,
      }),
    ).rejects.toEqual(new ShownToError('save'))
    expect(h.steps).toEqual([`sync ${home}`, `save ${home}`, 'sync stored'])
  })

  it('saves first when showing, then syncs', async () => {
    const h = harness()
    const saved = await changeShownTo({
      bookId: 'b',
      current: [home],
      persona: work,
      show: true,
      sync: h.sync,
      save: h.save,
    })
    expect(saved).toEqual([home, work])
    expect(h.steps).toEqual([`save ${home},${work}`, 'sync stored'])
  })
})
