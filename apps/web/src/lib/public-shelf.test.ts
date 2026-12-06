import { describe, expect, it } from 'vitest'

import { writePublicShelves } from './public-shelf'
import type { BookView } from './sealed-books'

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

const titles = (shelf: string) =>
  (JSON.parse(shelf) as { books: { title: string }[] }).books.map(
    (b) => b.title,
  )

describe('public shelves', () => {
  it('writes each public account’s books only, none of a private one', async () => {
    const written = new Map<string, string[]>()
    await writePublicShelves({
      user: 'me',
      personas: [
        { id: 'me', public: true },
        { id: work, public: true },
        { id: 'other', public: false },
      ],
      books,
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
        user: 'me',
        personas,
        books,
        write: offline,
        strict: false,
      }),
    ).toEqual({ incomplete: true })
    await expect(
      writePublicShelves({
        user: 'me',
        personas,
        books,
        write: offline,
        strict: true,
      }),
    ).rejects.toThrow('offline')
    expect(
      await writePublicShelves({
        user: 'me',
        personas,
        books,
        write: async () => {
          throw Object.assign(new Error('not public'), { status: 409 })
        },
        strict: true,
      }),
    ).toEqual({ incomplete: false })
  })
})
