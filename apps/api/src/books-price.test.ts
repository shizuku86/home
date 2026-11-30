import { beforeEach, describe, expect, it, vi } from 'vitest'

import { booksApp } from './books'

const { session } = vi.hoisted(() => ({ session: vi.fn() }))
vi.mock('./auth', () => ({
  createAuth: () => ({ api: { getSession: session } }),
}))

/** A fake D1 that records each batched statement with its values. */
function database(priceCode: string | null) {
  const batched: { sql: string; values: unknown[] }[] = []
  const statement = (sql: string) => {
    const self = {
      sql,
      values: [] as unknown[],
      bind: (...values: unknown[]) => {
        self.values = values
        return self
      },
      first: async () => {
        if (sql.includes('price_code') && sql.includes('FROM book WHERE'))
          return {
            reading_status: 'unread',
            genres: '["manga"]',
            series_id: null,
            rating_tenths: null,
            price_code: priceCode,
            cover_image_url: 'https://example.com/old.jpg',
          }
        if (sql.includes('FROM book b'))
          return {
            id: 'b1',
            title: '本',
            language: 'ja',
            reading_status: 'unread',
            genres: '[]',
            metadata_source: 'manual',
            created_at: 0,
            updated_at: 0,
          }
        return null
      },
      all: async () => ({ results: [] }),
      run: async () => ({ meta: { changes: 1 } }),
    }
    return self
  }
  return {
    batched,
    prepare: (sql: string) => statement(sql),
    batch: async (statements: { sql: string; values: unknown[] }[]) => {
      batched.push(...statements)
      return statements.map(() => ({ meta: { changes: 1 } }))
    },
  }
}

const patch = (db: ReturnType<typeof database>, body: unknown) =>
  booksApp.request(
    '/b1',
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    },
    { DB: db },
  )

const copyUpdate = (db: ReturnType<typeof database>) =>
  db.batched.find((item) => item.sql.includes('UPDATE book_copy SET purchase'))

beforeEach(() => {
  session.mockResolvedValue({ user: { id: 'owner' } })
})

describe('PATCH /{id} with a price code entered later', () => {
  it('fills in the price of new copies that have none', async () => {
    const db = database(null)
    const response = await patch(db, { priceCode: '1929979005207' })
    expect(response.status).toBe(200)
    const update = copyUpdate(db)
    expect(update?.sql).toMatch(/acquisition_condition = 'new'/)
    expect(update?.sql).toMatch(/purchase_price IS NULL/)
    expect(update?.values[0]).toBe(520)
  })

  it("replaces the old code's price but not one typed by hand", async () => {
    const db = database('1929979004002')
    await patch(db, { priceCode: '1929979005207' })
    // Only a price equal to the old code's 400 yen is replaced.
    expect(copyUpdate(db)?.values.at(-1)).toBe(400)
  })

  it('leaves copies alone when the code is cleared', async () => {
    const db = database('1929979005207')
    await patch(db, { priceCode: null })
    expect(copyUpdate(db)).toBeUndefined()
  })
})

describe('PATCH /{id} purchase price', () => {
  it('sets every copy: yen, no price, unknown, or not entered', async () => {
    for (const [input, columns] of [
      [880, [880, null]],
      [0, [0, null]],
      ['none', [null, 'none']],
      ['unknown', [null, 'unknown']],
      [null, [null, null]],
    ] as const) {
      const db = database(null)
      expect((await patch(db, { purchasePrice: input })).status).toBe(200)
      const update = copyUpdate(db)
      expect(update?.sql).toMatch(/purchase_price = \?, price_status = \?/)
      expect(update?.sql).toMatch(/WHERE book_id = \?$/)
      expect(update?.values).toEqual([...columns, expect.any(Number), 'b1'])
    }
  })

  it('wins over the price a new price code fills in', async () => {
    const db = database(null)
    await patch(db, { priceCode: '1929979005207', purchasePrice: 'none' })
    const updates = db.batched.filter((item) =>
      item.sql.includes('UPDATE book_copy SET purchase'),
    )
    // The price code leaves copies with no price or an unknown one alone.
    expect(updates[0].sql).toMatch(/price_status IS NULL/)
    expect(updates.map((item) => item.values.slice(0, 2))).toEqual([
      [520, expect.any(Number)],
      [null, 'none'],
    ])
  })

  it('refuses a negative price or another word', async () => {
    const db = database(null)
    expect((await patch(db, { purchasePrice: -1 })).status).toBe(400)
    expect((await patch(db, { purchasePrice: 'free' })).status).toBe(400)
  })
})

describe('PATCH /{id} cover approval', () => {
  const approved = (db: ReturnType<typeof database>) => {
    const [set] = db.batched
    const columns = set.sql.match(/SET (.*) WHERE/)![1].split(', ')
    const at = columns.indexOf('cover_approved_url = ?')
    return at < 0 ? undefined : set.values[at]
  }

  it('approves the cover as it is, or as it becomes', async () => {
    const db = database(null)
    await patch(db, { coverApproved: true })
    expect(approved(db)).toBe('https://example.com/old.jpg')

    const changed = database(null)
    await patch(changed, {
      coverImageUrl: 'https://example.com/new.jpg',
      coverApproved: true,
    })
    expect(approved(changed)).toBe('https://example.com/new.jpg')
  })

  it('forgets the approval when the cover changes, not when it stays', async () => {
    const changed = database(null)
    await patch(changed, { coverImageUrl: 'https://example.com/new.jpg' })
    expect(approved(changed)).toBeNull()

    // The edit form sends the cover it already had: the approval stays.
    const same = database(null)
    await patch(same, { coverImageUrl: 'https://example.com/old.jpg' })
    expect(approved(same)).toBeUndefined()
  })

  it('takes the approval back', async () => {
    const db = database(null)
    await patch(db, { coverApproved: false })
    expect(approved(db)).toBeNull()
  })
})

describe('PATCH /{id} temporary place', () => {
  it('records the place with the time, and clears both', async () => {
    const db = database(null)
    await patch(db, { temporaryLocation: ' 鞄の中 ' })
    const set = db.batched[0]
    expect(set.sql).toMatch(/temporary_location = \?, temporary_location_at/)
    expect(set.values).toContain('鞄の中')

    const cleared = database(null)
    await patch(cleared, { temporaryLocation: null })
    const [, place, at] = cleared.batched[0].values
    expect([place, at]).toEqual([null, null])
  })
})

describe('PATCH /{id} leaves out what it is not given', () => {
  it('keeps authors, tags, language, and source', async () => {
    const db = database(null)
    await patch(db, { readingStatus: 'reading' })
    const sql = db.batched.map((item) => item.sql).join(' ')
    expect(sql).not.toMatch(/DELETE FROM book_tag_assignment/)
    expect(sql).not.toMatch(/DELETE FROM book_author/)
    expect(sql).not.toMatch(/language = \?/)
    expect(sql).not.toMatch(/metadata_source = \?/)
  })
})

describe('publisher spelling', () => {
  it('writes KADOKAWA one way', async () => {
    const db = database(null)
    await patch(db, { publisher: 'ＫＡＤＯＫＡＷＡ' })
    expect(db.batched[0].values).toContain('KADOKAWA')
  })
})

describe('PATCH /{id} label number', () => {
  it('stores the number half-width, and clears it', async () => {
    const db = database(null)
    await patch(db, { labelNumber: ' ＫＣＡ４３７－１ ' })
    expect(db.batched[0].sql).toMatch(/label_number = \?/)
    expect(db.batched[0].values).toContain('KCA437-1')

    const cleared = database(null)
    await patch(cleared, { labelNumber: '' })
    expect(cleared.batched[0].sql).toMatch(/label_number = \?/)
    expect(cleared.batched[0].values).toContain(null)
  })
})

describe('PATCH /{id} reading note', () => {
  const note = (db: ReturnType<typeof database>) => {
    const [set] = db.batched
    const columns = set.sql.match(/SET (.*) WHERE/)![1].split(', ')
    const at = columns.indexOf('reading_note = ?')
    return at < 0 ? undefined : set.values[at]
  }

  it('keeps the Markdown as written, and clears it when empty', async () => {
    const markdown = '# 感想\n\n- **良かった**ところ\n'
    const db = database(null)
    expect((await patch(db, { readingNote: markdown })).status).toBe(200)
    expect(note(db)).toBe(markdown)

    const cleared = database(null)
    await patch(cleared, { readingNote: '  \n' })
    expect(note(cleared)).toBeNull()

    const untouched = database(null)
    await patch(untouched, { title: '本' })
    expect(note(untouched)).toBeUndefined()
  })
})

describe('PATCH /{id} reading note over the one it was written on', () => {
  /** A database whose conditional note update changes `changes` rows. */
  function noted(changes: number, current: string | null) {
    const db = database(null)
    const prepare = db.prepare
    db.prepare = (sql: string) => {
      const statement = prepare(sql)
      if (sql.startsWith('SELECT reading_note'))
        Object.assign(statement, {
          first: async () => ({ reading_note: current }),
        })
      return statement
    }
    // Writes go through a batch, with the library revision.
    const batch = db.batch
    db.batch = async (statements) => {
      const results = await batch(statements)
      return statements.map((item, index) =>
        item.sql.includes('AND reading_note IS ?')
          ? { meta: { changes } }
          : results[index],
      )
    }
    return db
  }

  it('saves when the note is still the one it was written on', async () => {
    const db = noted(1, '前')
    const response = await patch(db, {
      readingNote: '後',
      readingNoteBase: '前',
    })
    expect(response.status).toBe(200)
  })

  it('answers 409 with the newer note instead of overwriting it', async () => {
    const db = noted(0, '別の端末で書いた')
    const response = await patch(db, {
      readingNote: '後',
      readingNoteBase: '前',
    })
    expect(response.status).toBe(409)
    expect(await response.json()).toMatchObject({
      readingNote: '別の端末で書いた',
    })
  })
})
