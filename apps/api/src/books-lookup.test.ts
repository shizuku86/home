import { beforeEach, describe, expect, it, vi } from 'vitest'

import type * as seriesAi from './book-series-ai'
import { booksApp } from './books'

const { session, lookupBook, suggestSeries } = vi.hoisted(() => ({
  session: vi.fn(),
  lookupBook: vi.fn(),
  suggestSeries: vi.fn(),
}))
vi.mock('./auth', () => ({
  createAuth: () => ({ api: { getSession: session } }),
}))
vi.mock('./book-lookup', () => ({ lookupBook }))
vi.mock('./book-series-ai', async (importOriginal) => ({
  ...(await importOriginal<typeof seriesAi>()),
  suggestSeries,
}))

const metadata = {
  isbn13: '9784004319849',
  title: 'ハイチ革命の世界史',
  subtitle: null,
  publisher: '岩波書店',
  publishedDate: '2023-07',
  description: null,
  coverImageUrl: null,
  metadataSource: 'openbd',
  metadataSourceId: '9784004319849',
  amazonUrl: 'https://www.amazon.co.jp/s?k=9784004319849',
  amazonProductUrl: 'https://www.amazon.co.jp/dp/4004319846/',
  authors: [],
}

function database() {
  const statement = {
    bind: vi.fn(() => statement),
    all: vi.fn().mockResolvedValue({ results: [] }),
    first: vi.fn().mockResolvedValue(null),
  }
  return { prepare: vi.fn((_sql: string) => statement), statement }
}

async function lookup(db = database()) {
  const response = await booksApp.request(
    '/lookup?isbn=9784004319849',
    {},
    { DB: db, ANTHROPIC_API_KEY: 'test' },
  )
  expect(response.status).toBe(200)
  return response.json()
}

describe('authors of an existing series', () => {
  it('reuses the latest volume’s authors and roles', async () => {
    lookupBook.mockResolvedValue({
      ...metadata,
      authors: [{ name: '山田', role: '著者' }],
      seriesHints: [
        { label: '国会図書館のタイトル原文', value: '講座 日本の歴史' },
        { label: '国会図書館の巻', value: '3' },
      ],
    })
    const db = database()
    // The series already has a volume with curated roles.
    db.statement.first.mockResolvedValueOnce({ id: 'previous' })
    db.statement.all.mockImplementation(() => Promise.resolve({ results: [] }))
    db.statement.all
      .mockResolvedValueOnce({ results: [] }) // existing series names
      .mockResolvedValueOnce({
        results: [
          { name: '原作者', role: '原作' },
          { name: '作画者', role: '漫画' },
        ],
      })
    expect(await lookup(db)).toMatchObject({
      authors: [
        { name: '原作者', role: '原作' },
        { name: '作画者', role: '漫画' },
      ],
      authorsFromSeries: true,
      catalogAuthors: [{ name: '山田', role: '著者' }],
    })
    // The highest volume wins, not the most recently edited one.
    const latestSql = db.prepare.mock.calls
      .map(([sql]) => String(sql))
      .find((sql) => sql.includes('FROM book b') && sql.includes('LIMIT 1'))
    expect(latestSql).toMatch(/CAST\(b\.volume_number AS INTEGER\) END DESC/)
    expect(latestSql).not.toMatch(/ORDER BY b\.updated_at/)
    // Scoped to the user's own series.
    expect(latestSql).toContain('s.user_id = ?')
  })

  it('keeps the looked-up authors for a new series', async () => {
    suggestSeries.mockResolvedValue(null)
    lookupBook.mockResolvedValue({
      ...metadata,
      authors: [{ name: '山田', role: '著者' }],
      seriesHints: [],
    })
    expect(await lookup()).toMatchObject({
      authors: [{ name: '山田', role: '著者' }],
      authorsFromSeries: false,
    })
  })
})

beforeEach(() => {
  session.mockResolvedValue({ user: { id: 'owner' } })
  suggestSeries.mockReset()
})

describe('genre suggestion', () => {
  it('infers the genre and returns the clues for later re-checks', async () => {
    lookupBook.mockResolvedValue({
      ...metadata,
      seriesHints: [
        { label: '国会図書館のシリーズ・レーベル', value: '岩波新書 新赤版' },
        { label: '国会図書館の分類(NDC)', value: '259.3' },
        { label: 'openBDの分類(Cコード)', value: '0222' },
      ],
    })
    expect(await lookup()).toMatchObject({
      genre: 'nonfiction',
      classification: {
        cCode: '0222',
        ndc: ['259.3'],
        labels: ['岩波新書 新赤版'],
      },
    })
  })
})

describe('series suggestion order', () => {
  it('fills from catalog rules without calling Claude', async () => {
    lookupBook.mockResolvedValue({
      ...metadata,
      seriesHints: [
        { label: '国会図書館のタイトル原文', value: '講座 日本の歴史' },
        { label: '国会図書館の巻', value: '3' },
      ],
    })
    expect(await lookup()).toMatchObject({
      seriesName: '講座 日本の歴史',
      volumeNumber: '3',
      seriesSuggestedBy: 'catalog',
      labelName: null,
    })
    expect(suggestSeries).not.toHaveBeenCalled()
  })

  it('returns a label apart from the series', async () => {
    lookupBook.mockResolvedValue({
      ...metadata,
      seriesHints: [
        { label: 'openBDのシリーズ・レーベル', value: '岩波新書 新赤版' },
        { label: 'openBDの巻・番号', value: '1984' },
      ],
    })
    suggestSeries.mockResolvedValue(null)
    expect(await lookup()).toMatchObject({
      seriesName: null,
      volumeNumber: null,
      seriesSuggestedBy: null,
      labelName: '岩波新書 新赤版',
    })
  })

  it('drops a Claude answer that names the label as the series', async () => {
    lookupBook.mockResolvedValue({
      ...metadata,
      seriesHints: [{ label: 'openBDのシリーズ・レーベル', value: '角川文庫' }],
    })
    suggestSeries.mockResolvedValue({
      seriesName: '角川文庫',
      volumeNumber: '15706',
    })
    expect(await lookup()).toMatchObject({
      seriesName: null,
      volumeNumber: null,
      labelName: '角川文庫',
    })
  })

  it('keeps a work Claude finds under a label (竜の道)', async () => {
    lookupBook.mockResolvedValue({
      ...metadata,
      seriesHints: [
        { label: 'openBDのシリーズ・レーベル', value: '幻冬舎文庫' },
      ],
    })
    suggestSeries.mockResolvedValue({ seriesName: '竜の道', volumeNumber: '2' })
    expect(await lookup()).toMatchObject({
      seriesName: '竜の道',
      volumeNumber: '2',
      seriesSuggestedBy: 'ai',
      labelName: '幻冬舎文庫',
    })
  })

  it('asks Claude only when the rules cannot name a series', async () => {
    lookupBook.mockResolvedValue({ ...metadata, seriesHints: [] })
    suggestSeries.mockResolvedValue({
      seriesName: 'ハイチ革命の世界史',
      volumeNumber: null,
    })
    expect(await lookup()).toMatchObject({
      seriesName: 'ハイチ革命の世界史',
      seriesSuggestedBy: 'ai',
    })
    expect(suggestSeries).toHaveBeenCalledOnce()
  })

  it('leaves the fields empty when neither source has an answer', async () => {
    lookupBook.mockResolvedValue({ ...metadata, seriesHints: [] })
    suggestSeries.mockResolvedValue(null)
    expect(await lookup()).toMatchObject({
      seriesName: null,
      volumeNumber: null,
      seriesSuggestedBy: null,
    })
  })
})
