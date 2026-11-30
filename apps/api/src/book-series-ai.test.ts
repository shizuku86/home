import { beforeEach, describe, expect, it, vi } from 'vitest'

import { groundSuggestion, kanjiNumber, suggestSeries } from './book-series-ai'
import type { SeriesInput } from './book-series-ai'

const { parse } = vi.hoisted(() => ({ parse: vi.fn() }))
vi.mock('@anthropic-ai/sdk', () => ({
  default: class {
    messages = { parse }
  },
}))

// Clues returned for ミハルの戦場 1 (9784098540877) by openBD and NDL Search.
const manga: SeriesInput = {
  title: "ミハルの戦場 = MIHARU'S SEAT OF WAR. 1",
  subtitle: null,
  publisher: '小学館',
  authors: [],
  seriesHints: [
    { label: 'openBDのシリーズ・レーベル', value: 'マンガワンコミックス' },
    { label: '国会図書館のタイトル原文', value: 'ミハルの戦場' },
    { label: '国会図書館の巻', value: '1' },
    { label: '国会図書館の分類(NDC)', value: '726.1' },
  ],
  cCode: null,
  existingSeries: [],
}

// Clues returned for 9784004319849 (岩波新書 新赤版 1984).
const shinsho: SeriesInput = {
  title: 'ハイチ革命の世界史',
  subtitle: '奴隷たちがきりひらいた近代',
  publisher: '岩波書店',
  authors: [],
  seriesHints: [
    { label: 'openBDのシリーズ・レーベル', value: '岩波新書 新赤版' },
    { label: 'openBDの巻・番号', value: '1984' },
    { label: '国会図書館の分類(NDC)', value: '259.3' },
  ],
  cCode: null,
  existingSeries: [],
}

describe('groundSuggestion', () => {
  it('accepts a series and volume found in the catalog data', () => {
    expect(
      groundSuggestion(manga, {
        seriesName: 'ミハルの戦場',
        volumeNumber: '1',
      }),
    ).toEqual({ seriesName: 'ミハルの戦場', volumeNumber: '1' })
    expect(
      groundSuggestion(shinsho, {
        seriesName: '岩波新書 新赤版',
        volumeNumber: '1984',
      }),
    ).toEqual({ seriesName: '岩波新書 新赤版', volumeNumber: '1984' })
  })

  it('drops invented names and numbers', () => {
    expect(
      groundSuggestion(manga, { seriesName: '架空の作品', volumeNumber: '7' }),
    ).toEqual({ seriesName: null, volumeNumber: null })
  })

  it('does not treat classification codes as evidence', () => {
    // 726 and 1 only appear in NDC 726.1 here.
    const withoutVolume = {
      ...manga,
      title: 'ミハルの戦場',
      seriesHints: manga.seriesHints.filter(
        (hint) => hint.label !== '国会図書館の巻',
      ),
    }
    expect(
      groundSuggestion(withoutVolume, {
        seriesName: null,
        volumeNumber: '726',
      }),
    ).toEqual({ seriesName: null, volumeNumber: null })
    expect(
      groundSuggestion(withoutVolume, { seriesName: null, volumeNumber: '1' }),
    ).toEqual({ seriesName: null, volumeNumber: null })
  })

  it('normalizes volumes to Arabic numerals and accepts kanji sources', () => {
    const kanji = { ...manga, title: 'ミハルの戦場 第十二巻', seriesHints: [] }
    expect(
      groundSuggestion(kanji, {
        seriesName: 'ミハルの戦場',
        volumeNumber: '１２',
      }),
    ).toEqual({ seriesName: 'ミハルの戦場', volumeNumber: '12' })
    expect(
      groundSuggestion(
        { ...shinsho, title: '細雪 上', seriesHints: [] },
        { seriesName: null, volumeNumber: '上' },
      ),
    ).toEqual({ seriesName: null, volumeNumber: '上' })
  })

  it('does not read bunko author marks as volume numbers', () => {
    // Real NDL data for 9784101010014: `新潮文庫 ; な-1-1`.
    const bunko: SeriesInput = {
      ...shinsho,
      title: '吾輩は猫である',
      subtitle: null,
      seriesHints: [
        { label: '国会図書館のシリーズ・レーベル', value: '新潮文庫 ; な-1-1' },
      ],
    }
    expect(
      groundSuggestion(bunko, { seriesName: '新潮文庫', volumeNumber: '1' }),
    ).toEqual({ seriesName: '新潮文庫', volumeNumber: null })
    // A label serial number after `;` still counts.
    const numbered: SeriesInput = {
      ...shinsho,
      seriesHints: [
        {
          label: '国会図書館のシリーズ・レーベル',
          value: '岩波新書 新赤版 ; 1984',
        },
      ],
    }
    expect(
      groundSuggestion(numbered, {
        seriesName: '岩波新書 新赤版',
        volumeNumber: '1984',
      }),
    ).toEqual({ seriesName: '岩波新書 新赤版', volumeNumber: '1984' })
  })

  it.each(['openBDの巻・番号', '国会図書館の巻'])(
    'ignores an author mark placed in the %s field',
    (label) => {
      const marked: SeriesInput = {
        ...shinsho,
        title: '吾輩は猫である',
        subtitle: null,
        seriesHints: [
          { label: 'openBDのシリーズ・レーベル', value: '新潮文庫' },
          { label, value: 'な-1-1' },
        ],
      }
      expect(
        groundSuggestion(marked, { seriesName: '新潮文庫', volumeNumber: '1' }),
      ).toEqual({ seriesName: '新潮文庫', volumeNumber: null })
    },
  )

  it('rejects an existing series that the catalog data does not mention', () => {
    expect(
      groundSuggestion(
        { ...manga, existingSeries: ['別の作品'] },
        { seriesName: '別の作品', volumeNumber: null },
      ),
    ).toEqual({ seriesName: null, volumeNumber: null })
  })

  it("reuses the user's existing spelling", () => {
    expect(
      groundSuggestion(
        { ...manga, existingSeries: ['ミハルの戦場'] },
        { seriesName: 'ミハルの 戦場', volumeNumber: null },
      ),
    ).toEqual({ seriesName: 'ミハルの戦場', volumeNumber: null })
  })
})

describe('kanjiNumber', () => {
  it.each([
    ['十', 10],
    ['十二', 12],
    ['二十', 20],
    ['百五', 105],
    ['二〇二', 202],
  ])('%s → %d', (value, expected) => {
    expect(kanjiNumber(value)).toBe(expected)
  })
})

describe('suggestSeries', () => {
  beforeEach(() => parse.mockReset())

  it('is skipped without an API key', async () => {
    expect(await suggestSeries(manga, {})).toBeNull()
    expect(parse).not.toHaveBeenCalled()
  })

  it('returns the grounded answer from Claude', async () => {
    parse.mockResolvedValue({
      stop_reason: 'end_turn',
      parsed_output: { seriesName: 'ミハルの戦場', volumeNumber: '1' },
    })
    expect(await suggestSeries(manga, { ANTHROPIC_API_KEY: 'test' })).toEqual({
      seriesName: 'ミハルの戦場',
      volumeNumber: '1',
    })
    const request = parse.mock.calls[0][0]
    expect(request.model).toBe('claude-haiku-5-5')
    expect(request.messages[0].content).toContain('マンガワンコミックス')
  })

  it('returns null when Claude fails, refuses, or invents everything', async () => {
    parse.mockRejectedValueOnce(new Error('network'))
    expect(await suggestSeries(manga, { ANTHROPIC_API_KEY: 'test' })).toBeNull()
    parse.mockResolvedValueOnce({ stop_reason: 'refusal', parsed_output: null })
    expect(await suggestSeries(manga, { ANTHROPIC_API_KEY: 'test' })).toBeNull()
    parse.mockResolvedValueOnce({
      stop_reason: 'end_turn',
      parsed_output: { seriesName: '架空', volumeNumber: '99' },
    })
    expect(await suggestSeries(manga, { ANTHROPIC_API_KEY: 'test' })).toBeNull()
  })
})
