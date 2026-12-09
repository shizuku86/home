import { describe, expect, it } from 'vitest'

import { writePublicShelves } from './public-shelf'
import { defaultShelfSettings } from './shelf/shelf-settings'
import type { BookView } from './books/book-view'

const work = '11111111-1111-4111-8111-111111111111'

function book(title: string, fields: Partial<BookView>) {
  return {
    id: title,
    title,
    subtitle: null,
    authors: [],
    seriesName: null,
    volumeNumber: null,
    publisher: null,
    coverImageUrl: null,
    tags: [],
    readingStatus: 'read',
    rating: null,
    visibility: 'private',
    shownTo: [],
    createdAt: '2026-12-06T00:00:00Z',
    ...fields,
  } as unknown as BookView
}

const books = [
  book('公開', { visibility: 'public' }),
  book('仕事', { shownTo: [work] }),
  book('非公開', {}),
]

const readAt = { audienceId: 'library', epoch: '1', version: '5' }
const read = async () => ({ books, readAt })

const titles = (shelf: string) =>
  (JSON.parse(shelf) as { books: { title: string }[] }).books.map(
    (b) => b.title,
  )

describe('public shelves', () => {
  it('writes each public account’s books only, none of a private one', async () => {
    const written = new Map<string, string[]>()
    await writePublicShelves({
      settings: () => defaultShelfSettings,
      user: 'me',
      personas: [
        { id: 'me', public: true },
        { id: work, public: true },
        { id: 'other', public: false },
      ],
      read,
      write: async (persona, shelf) => {
        written.set(persona, titles(shelf))
      },
      strict: false,
    })
    expect(Object.fromEntries(written)).toEqual({
      me: ['公開'],
      [work]: ['仕事'],
    })
  })

  it('tries a failure again later, or throws it when narrowing; skips one no longer public', async () => {
    const offline = async () => {
      throw Object.assign(new Error('offline'), { status: 0 })
    }
    const personas = [{ id: 'me', public: true }]
    expect(
      await writePublicShelves({
        settings: () => defaultShelfSettings,
        user: 'me',
        personas,
        read,
        write: offline,
        strict: false,
      }),
    ).toEqual({ incomplete: true })
    await expect(
      writePublicShelves({
        settings: () => defaultShelfSettings,
        user: 'me',
        personas,
        read,
        write: offline,
        strict: true,
      }),
    ).rejects.toThrow('offline')
    expect(
      await writePublicShelves({
        settings: () => defaultShelfSettings,
        user: 'me',
        personas,
        read,
        write: async () => {
          throw Object.assign(new Error('not public'), {
            status: 409,
            reason: 'not-public',
          })
        },
        strict: true,
      }),
    ).toEqual({ incomplete: false })
  })

  it('reads the books again once when they were out of date', async () => {
    const reads: boolean[] = []
    const written: string[] = []
    await writePublicShelves({
      settings: () => defaultShelfSettings,
      user: 'me',
      personas: [{ id: 'me', public: true }],
      read: async (fresh) => {
        reads.push(fresh)
        return {
          books: fresh ? [] : books,
          readAt: { ...readAt, version: fresh ? '6' : '5' },
        }
      },
      write: async (_persona, shelf, at) => {
        if (at.version === '5')
          throw Object.assign(new Error('stale'), {
            status: 409,
            reason: 'stale',
          })
        written.push(...titles(shelf))
      },
      strict: true,
    })
    expect(reads).toEqual([false, true])
    expect(written).toEqual([])
    // Always out of date: given up, and thrown when narrowing.
    await expect(
      writePublicShelves({
        settings: () => defaultShelfSettings,
        user: 'me',
        personas: [{ id: 'me', public: true }],
        read,
        write: async () => {
          throw Object.assign(new Error('stale'), {
            status: 409,
            reason: 'stale',
          })
        },
        strict: true,
      }),
    ).rejects.toThrow('stale')
  })
})
