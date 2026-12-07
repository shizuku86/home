import { describe, expect, it } from 'vitest'

import {
  ShownToError,
  changeAccountSleep,
  changeShownTo,
  changeVisibility,
  narrowFirst,
} from './shown-to'
import { syncAddedAccounts } from './sealed-library/sync-added-accounts'
import type { BookView } from './books/book-view'
import type { SyncOptions } from './sealed-library/library-vault'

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

describe('syncing the added accounts', () => {
  const ok = async () => ({ incomplete: false })
  const offline = async () => {
    throw Object.assign(new Error('offline'), { status: 0 })
  }
  const gone = async () => {
    throw Object.assign(new Error('gone'), { status: 403 })
  }

  it('tries a failed account again later, and skips one the server lost', async () => {
    expect(
      await syncAddedAccounts({
        personas: [{ id: work, hasAudience: true }],
        sync: offline,
      }),
    ).toEqual({ incomplete: true })
    expect(
      await syncAddedAccounts({
        personas: [{ id: work, hasAudience: true }],
        sync: gone,
      }),
    ).toEqual({ incomplete: false })
  })

  it('throws when the account a book is taken off fails, so nothing is saved', async () => {
    for (const sync of [offline, gone])
      await expect(
        syncAddedAccounts({
          personas: [
            { id: home, hasAudience: true },
            { id: work, hasAudience: true },
          ],
          sync: (persona) => (persona === work ? sync() : ok()),
          required: work,
        }),
      ).rejects.toThrow()
    // Nor when its keys are not in this vault.
    await expect(
      syncAddedAccounts({
        personas: [{ id: home, hasAudience: true }],
        sync: ok,
        required: work,
      }),
    ).rejects.toThrow()
    // Another account failing does not stop it.
    expect(
      await syncAddedAccounts({
        personas: [
          { id: home, hasAudience: true },
          { id: work, hasAudience: true },
        ],
        sync: (persona) => (persona === home ? offline() : ok()),
        required: work,
      }),
    ).toEqual({ incomplete: true })
  })
})

describe('the sleep records of added accounts', () => {
  it('are shared only by the accounts chosen', async () => {
    const seen: string[] = []
    await syncAddedAccounts({
      personas: [
        { id: work, hasAudience: true, sleep: true },
        { id: home, hasAudience: false },
      ],
      sync: async (persona, _audience, sleep) => {
        seen.push(`${persona === work ? 'work' : 'home'} ${String(sleep)}`)
        return { incomplete: false }
      },
    })
    expect(seen).toEqual(['work true', 'home false'])
  })
})

describe('changing whether an added account shares the sleep records', () => {
  function steps(fail = false) {
    const seen: string[] = []
    return {
      seen,
      sync: async (options?: SyncOptions) => {
        seen.push(
          options
            ? `sync ${JSON.stringify(options.sleep)} required ${options.required ?? ''}`
            : 'sync',
        )
        if (fail && options) throw new Error('offline')
      },
      save: async (shared: boolean) => {
        seen.push(`save ${String(shared)}`)
      },
    }
  }

  it('takes them off the account’s shelf before saving, and saves nothing if that fails', async () => {
    const ok = steps()
    await changeAccountSleep({ persona: work, shared: false, ...ok })
    expect(ok.seen).toEqual([
      `sync {"${work}":false} required ${work}`,
      'save false',
    ])
    const offline = steps(true)
    await expect(
      changeAccountSleep({ persona: work, shared: false, ...offline }),
    ).rejects.toThrow()
    expect(offline.seen).toEqual([`sync {"${work}":false} required ${work}`])
  })

  it('saves first when sharing, then syncs', async () => {
    const ok = steps()
    await changeAccountSleep({ persona: work, shared: true, ...ok })
    expect(ok.seen).toEqual(['save true', 'sync'])
  })
})

describe('making a book private', () => {
  function steps(fail: { sync?: boolean; save?: boolean } = {}) {
    const seen: string[] = []
    const book = { id: 'b', visibility: 'public' } as unknown as BookView
    return {
      seen,
      sync: async (options?: SyncOptions) => {
        seen.push(
          options?.books
            ? `sync ${String(options.books([book]).at(0)?.visibility)}`
            : 'sync',
        )
        if (fail.sync && options?.books) throw new Error('offline')
      },
      save: async () => {
        seen.push('save')
        if (fail.save) throw new Error('refused')
        return 'saved'
      },
    }
  }

  it('takes it off the shelves first, and saves nothing if that fails', async () => {
    const ok = steps()
    expect(await changeVisibility({ bookId: 'b', show: false, ...ok })).toBe(
      'saved',
    )
    expect(ok.seen).toEqual(['sync private', 'save', 'sync'])
    const offline = steps({ sync: true })
    await expect(
      changeVisibility({ bookId: 'b', show: false, ...offline }),
    ).rejects.toEqual(new ShownToError('shelf'))
    expect(offline.seen).toEqual(['sync private'])
  })

  it('puts the shelves back when the save fails, and saves first when made public', async () => {
    const refused = steps({ save: true })
    await expect(
      changeVisibility({ bookId: 'b', show: false, ...refused }),
    ).rejects.toEqual(new ShownToError('save'))
    expect(refused.seen).toEqual(['sync private', 'save', 'sync'])
    const shown = steps()
    await changeVisibility({ bookId: 'b', show: true, ...shown })
    expect(shown.seen).toEqual(['save', 'sync'])
    const notShown = steps({ save: true })
    await expect(
      changeVisibility({ bookId: 'b', show: true, ...notShown }),
    ).rejects.toEqual(new ShownToError('save'))
    expect(notShown.seen).toEqual(['save', 'sync'])
  })
})

describe('saving a change that shows books to fewer people', () => {
  const books = [
    { id: 'a', visibility: 'public' },
    { id: 'b', visibility: 'public' },
  ] as unknown as BookView[]

  function steps(fail: { sync?: boolean; save?: boolean } = {}) {
    const seen: string[] = []
    return {
      seen,
      sync: async (options?: SyncOptions) => {
        seen.push(
          options?.books
            ? `sync ${options
                .books(books)
                .map((b) => `${b.id}:${b.visibility}`)
                .join(',')}`
            : 'sync',
        )
        if (fail.sync && options?.books) throw new Error('offline')
      },
      save: async () => {
        seen.push('save')
        if (fail.save) throw new Error('refused')
        return 2
      },
    }
  }

  it('writes the shelves as the change leaves them, then saves (deleting, or many at once)', async () => {
    const deleting = steps()
    expect(
      await narrowFirst({
        books: (all) => all.filter((b) => b.id !== 'a'),
        ...deleting,
      }),
    ).toBe(2)
    expect(deleting.seen).toEqual(['sync b:public', 'save', 'sync'])
    const many = steps()
    await narrowFirst({
      books: (all) =>
        all.map((b) => ({ ...b, visibility: 'private' as const })),
      ...many,
    })
    expect(many.seen[0]).toBe('sync a:private,b:private')
  })

  it('saves nothing when the shelves cannot be written, and puts them back when the save fails', async () => {
    const offline = steps({ sync: true })
    await expect(
      narrowFirst({ books: (all) => all.slice(1), ...offline }),
    ).rejects.toEqual(new ShownToError('shelf'))
    expect(offline.seen).toEqual(['sync b:public'])
    const refused = steps({ save: true })
    await expect(
      narrowFirst({ books: (all) => all.slice(1), ...refused }),
    ).rejects.toEqual(new ShownToError('save'))
    expect(refused.seen).toEqual(['sync b:public', 'save', 'sync'])
  })
})
