import { describe, expect, it } from 'vitest'

import {
  inferLabel,
  inferLabelNumber,
  inferSeriesFromCatalog,
  parseVolume,
  splitVolumeFromTitle,
} from './book-series-rules'
import type { SeriesRuleInput } from './book-series-rules'

const none = { cCode: null }

describe('inferLabel', () => {
  it('takes the label name without its serial or author mark', () => {
    expect(
      inferLabel({
        seriesHints: [
          {
            label: '国会図書館のシリーズ・レーベル',
            value: '新潮文庫 ; な-1-1',
          },
          { label: 'openBDのシリーズ・レーベル', value: '新潮文庫' },
        ],
      }),
    ).toBe('新潮文庫')
    expect(
      inferLabel({
        seriesHints: [
          { label: 'openBDのシリーズ・レーベル', value: 'ジャンプコミックス' },
        ],
      }),
    ).toBe('ジャンプコミックス')
    expect(inferLabel({ seriesHints: [] })).toBeNull()
  })
})

describe('inferLabelNumber', () => {
  const ob = (label: string, number: string) => [
    { label: 'openBDのシリーズ・レーベル', value: label },
    { label: 'openBDのレーベル番号', value: number },
  ]

  it("takes openBD's collection number (双葉文庫 す-12-01)", () => {
    expect(
      inferLabelNumber({ ...none, seriesHints: ob('双葉文庫', 'す-12-01') }),
    ).toBe('す-12-01')
  })

  it('drops a trailing catalog note (宝島社文庫 Cし-7-3. [このミス大賞])', () => {
    expect(
      inferLabelNumber({
        ...none,
        seriesHints: ob('宝島社文庫', 'Cし-7-3. [このミス大賞]'),
      }),
    ).toBe('Cし-7-3')
  })

  it("falls back to NDL's `label ; number`", () => {
    expect(
      inferLabelNumber({
        ...none,
        seriesHints: [
          {
            label: '国会図書館のシリーズ・レーベル',
            value: '講談社文庫 ; し104-5',
          },
        ],
      }),
    ).toBe('し104-5')
  })

  it("uses a numbered NDL volume as a non-comic label's serial", () => {
    expect(
      inferLabelNumber({
        ...none,
        seriesHints: [
          {
            label: '国会図書館のシリーズ・レーベル',
            value: '岩波新書 新赤版',
          },
          { label: '国会図書館の巻', value: '1984' },
        ],
      }),
    ).toBe('1984')
  })

  it("keeps a comic's label code but not its bare volume", () => {
    expect(
      inferLabelNumber({
        cCode: '0979',
        seriesHints: ob('角川コミックス・エース', 'KCA437-1'),
      }),
    ).toBe('KCA437-1')
    expect(
      inferLabelNumber({
        cCode: '0979',
        seriesHints: [
          ...ob('ジャンプコミックス', '12'),
          {
            label: '国会図書館のシリーズ・レーベル',
            value: 'ジャンプコミックス',
          },
          { label: '国会図書館の巻', value: '12' },
        ],
      }),
    ).toBeNull()
  })

  it('is null without a label number', () => {
    expect(
      inferLabelNumber({
        ...none,
        seriesHints: [
          { label: 'openBDのシリーズ・レーベル', value: '新潮文庫' },
        ],
      }),
    ).toBeNull()
  })
})

describe('inferSeriesFromCatalog', () => {
  it('uses the work title and NDL volume for comics (ミハルの戦場 1)', () => {
    const input: SeriesRuleInput = {
      ...none,
      title: "ミハルの戦場 = MIHARU'S SEAT OF WAR. 1",
      seriesHints: [
        {
          label: 'openBDのタイトル原文',
          value: "ミハルの戦場 = MIHARU'S SEAT OF WAR. 1",
        },
        { label: 'openBDのシリーズ・レーベル', value: 'マンガワンコミックス' },
        { label: '国会図書館のタイトル原文', value: 'ミハルの戦場' },
        {
          label: '国会図書館のシリーズ・レーベル',
          value: 'マンガワンコミックス',
        },
        { label: '国会図書館の巻', value: '1' },
        { label: '国会図書館の分類(NDC)', value: '726.1' },
      ],
    }
    expect(inferSeriesFromCatalog(input)).toEqual({
      seriesName: 'ミハルの戦場',
      volumeNumber: '1',
    })
  })

  it('reads the volume from the openBD title when NDL has no record', () => {
    const input: SeriesRuleInput = {
      ...none,
      title: "ミハルの戦場 = MIHARU'S SEAT OF WAR. 3",
      seriesHints: [
        {
          label: 'openBDのタイトル原文',
          value: "ミハルの戦場 = MIHARU'S SEAT OF WAR. 3",
        },
        { label: 'openBDのシリーズ・レーベル', value: 'マンガワンコミックス' },
      ],
    }
    expect(inferSeriesFromCatalog(input)).toEqual({
      seriesName: 'ミハルの戦場',
      volumeNumber: '3',
    })
  })

  it('recognizes comics from the C-code and converts kanji volumes', () => {
    expect(
      inferSeriesFromCatalog({
        title: '作品名 第十二巻',
        seriesHints: [],
        cCode: '0979',
      }),
    ).toEqual({ seriesName: '作品名', volumeNumber: '12' })
  })

  it('keeps the work title for comics whose volume is unknown', () => {
    expect(
      inferSeriesFromCatalog({
        title: '読み切り作品集',
        seriesHints: [
          { label: 'openBDのシリーズ・レーベル', value: 'ジャンプコミックス' },
        ],
        cCode: null,
      }),
    ).toEqual({ seriesName: '読み切り作品集', volumeNumber: null })
  })

  it('never makes a label the series (岩波新書 新赤版 1984)', () => {
    expect(
      inferSeriesFromCatalog({
        ...none,
        title: 'ハイチ革命の世界史',
        seriesHints: [
          { label: 'openBDのシリーズ・レーベル', value: '岩波新書 新赤版' },
          { label: 'openBDの巻・番号', value: '1984' },
          {
            label: '国会図書館のシリーズ・レーベル',
            value: '岩波新書 新赤版 ; 1984',
          },
          { label: '国会図書館の分類(NDC)', value: '259.3' },
        ],
      }),
    ).toBeNull()
  })

  it('does not read a numeric NDL volume under a label as a volume', () => {
    expect(
      inferSeriesFromCatalog({
        ...none,
        title: 'ハイチ革命の世界史',
        seriesHints: [
          { label: '国会図書館のタイトル原文', value: 'ハイチ革命の世界史' },
          { label: '国会図書館のシリーズ・レーベル', value: '岩波新書 新赤版' },
          { label: '国会図書館の巻', value: '1984' },
        ],
      }),
    ).toBeNull()
  })

  it('uses the work title for a numbered work without a label', () => {
    expect(
      inferSeriesFromCatalog({
        ...none,
        title: '講座 日本の歴史 3',
        seriesHints: [
          { label: '国会図書館のタイトル原文', value: '講座 日本の歴史' },
          { label: '国会図書館の巻', value: '3' },
        ],
      }),
    ).toEqual({ seriesName: '講座 日本の歴史', volumeNumber: '3' })
  })

  it('ignores bunko author marks (新潮文庫 ; な-1-1)', () => {
    expect(
      inferSeriesFromCatalog({
        ...none,
        title: '吾輩は猫である',
        seriesHints: [
          { label: 'openBDのシリーズ・レーベル', value: '新潮文庫' },
          {
            label: '国会図書館のシリーズ・レーベル',
            value: '新潮文庫 ; な-1-1',
          },
          { label: '国会図書館の分類(NDC)', value: '913.6' },
        ],
      }),
    ).toBeNull()
  })

  it('uses the work title for numbered novels such as 上下巻', () => {
    expect(
      inferSeriesFromCatalog({
        ...none,
        title: '細雪 上',
        seriesHints: [
          { label: '国会図書館のタイトル原文', value: '細雪' },
          { label: '国会図書館の巻', value: '上' },
          {
            label: '国会図書館のシリーズ・レーベル',
            value: '新潮文庫 ; た-1-1',
          },
        ],
      }),
    ).toEqual({ seriesName: '細雪', volumeNumber: '上' })
  })

  it.each([
    ['細雪 上', '上'],
    ['細雪 上巻', '上'],
    ['細雪下巻', '下'],
    ['細雪（上）', '上'],
    ['細雪 前編', '前'],
    ['細雪後編', '後'],
  ])(
    'detects the part in the title %s when NDL has no record',
    (title, part) => {
      expect(
        inferSeriesFromCatalog({
          ...none,
          title,
          seriesHints: [
            { label: 'openBDのタイトル原文', value: title },
            { label: 'openBDのシリーズ・レーベル', value: '新潮文庫' },
          ],
        }),
      ).toEqual({ seriesName: '細雪', volumeNumber: part })
    },
  )

  it.each(['上', '上巻', '(上)', '前編'])(
    'detects the part from an openBD volume field of %s',
    (volume) => {
      expect(
        inferSeriesFromCatalog({
          ...none,
          title: '細雪',
          seriesHints: [
            { label: 'openBDのシリーズ・レーベル', value: '新潮文庫' },
            { label: 'openBDの巻・番号', value: volume },
          ],
        }),
      ).toEqual({
        seriesName: '細雪',
        volumeNumber: volume.includes('前') ? '前' : '上',
      })
    },
  )

  it('returns null without any clue, so Claude can be asked', () => {
    expect(
      inferSeriesFromCatalog({ ...none, title: '単発の本', seriesHints: [] }),
    ).toBeNull()
  })
})

describe('parseVolume', () => {
  it.each([
    ['1', '1'],
    ['０３', '3'],
    ['第3巻', '3'],
    ['十二', '12'],
    ['下', '下'],
    ['上巻', '上'],
    ['（下）', '下'],
    ['後編', '後'],
    ['な-1-1', null],
    ['0', null],
    ['', null],
  ])('%s → %s', (value, expected) => {
    expect(parseVolume(value)).toBe(expected)
  })
})

describe('splitVolumeFromTitle', () => {
  it.each([
    ['ワンピース 105', 'ワンピース', '105'],
    // Catalogs put a period before the volume.
    ['WIND BREAKER. 2', 'WIND BREAKER', '2'],
    ['雷雷雷. 1', '雷雷雷', '1'],
    // Periods and full stops that belong to the title stay.
    ['Q.E.D. 5', 'Q.E.D.', '5'],
    ['のあ先輩はともだち。 2', 'のあ先輩はともだち。', '2'],
    ['作品名 第3巻', '作品名', '3'],
    ['作品名第3巻', '作品名', '3'],
    ['吾輩は猫である', '吾輩は猫である', null],
    ['1984年', '1984年', null],
  ])('%s → %s / %s', (title, work, volume) => {
    expect(splitVolumeFromTitle(title)).toEqual({ work, volume })
  })
})

describe('VOL-style volume markers', () => {
  it.each([
    ['作品名 VOL.3', '作品名', '3'],
    ['作品名 Vol. 12', '作品名', '12'],
    ['作品名volume 2', '作品名', '2'],
    ['WORKS vol3', 'WORKS', '3'],
    ['作品名 No.5', '作品名', '5'],
    ['作品名 #4', '作品名', '4'],
  ])('%s → %s / %s', (title, work, volume) => {
    expect(splitVolumeFromTitle(title)).toEqual({ work, volume })
  })

  it.each([
    ['C# 7', 'C#', '7'],
    ['NARUTO 巻ノ1', 'NARUTO', '1'],
    ['NARUTO. 巻ノ2', 'NARUTO', '2'],
    ['NARUTO 巻ノ七十二', 'NARUTO', '72'],
    ['作品名 巻之三', '作品名', '3'],
    // The particle の is part of a title, not a volume marker.
    ['源氏物語絵巻の一', '源氏物語絵巻の一', null],
    ['機動戦士ガンダムⅢ VOL.2', '機動戦士ガンダムⅢ', '2'],
    ['㍿物語 VOL.2', '㍿物語', '2'],
    ['作品名 ＶＯＬ．２', '作品名', '2'],
    ['エネルギー=mc2', 'エネルギー=mc2', null],
    ['ルリドラゴン＝RURIDRAGON 1', 'ルリドラゴン', '1'],
  ])('keeps names and formulas: %s', (title, work, volume) => {
    expect(splitVolumeFromTitle(title)).toEqual({ work, volume })
  })

  it('parses catalog volume fields such as Vol.3', () => {
    expect(parseVolume('Vol.3')).toBe('3')
    expect(parseVolume('巻ノ1')).toBe('1')
    expect(parseVolume('巻ノ十')).toBe('10')
    expect(parseVolume('VOLUME 10')).toBe('10')
  })
})
