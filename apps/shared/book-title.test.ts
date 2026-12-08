import { describe, expect, it } from 'vitest'

import {
  dropParallelTitle,
  dropTrailingSeparator,
  dropVolumeSeparator,
  splitCatalogTitle,
} from './book-title'

describe('splitCatalogTitle', () => {
  it('splits the catalog subtitle separator', () => {
    expect(
      splitCatalogTitle(
        'LINE公式アカウント集客・販促ガイド : コストゼロでも効果が出る!',
        null,
      ),
    ).toEqual({
      title: 'LINE公式アカウント集客・販促ガイド',
      subtitle: 'コストゼロでも効果が出る!',
    })
  })

  it('keeps an explicit subtitle and titles without the separator', () => {
    expect(splitCatalogTitle('A : B', 'C')).toEqual({
      title: 'A : B',
      subtitle: 'C',
    })
    expect(splitCatalogTitle('Re:ゼロから始める異世界生活', null)).toEqual({
      title: 'Re:ゼロから始める異世界生活',
      subtitle: null,
    })
  })
})

describe('dropParallelTitle', () => {
  it.each([
    // Real openBD titles.
    ['ルリドラゴン = RURIDRAGON 1', 'ルリドラゴン 1'],
    ["ミハルの戦場 = MIHARU'S SEAT OF WAR. 1", 'ミハルの戦場 1'],
    // The main title already has the volume.
    ['作品名 3 = TITLE 3', '作品名 3'],
    ['作品名 第3巻 = TITLE 3', '作品名 第3巻'],
    ['作品名3巻 = TITLE 3', '作品名3巻'],
    ['細雪 上 = SASAMEYUKI 1', '細雪 上'],
    // A work title that ends in a number is not a volume.
    ['ウルトラマン80 = ULTRAMAN EIGHTY 1', 'ウルトラマン80 1'],
    // No volume anywhere.
    ['作品名 = The Work', '作品名'],
    // Not a parallel title: keep as is.
    ['E = mc2', 'E = mc2'],
    ['方程式 = 0', '方程式 = 0'],
    ['解 = x + 1', '解 = x + 1'],
    ['温度 = 20 °C', '温度 = 20 °C'],
    ['比 = a/b', '比 = a/b'],
    ['数式 = 日本語の説明', '数式 = 日本語の説明'],
    ['吾輩は猫である', '吾輩は猫である'],
  ])('%s → %s', (title, expected) => {
    expect(dropParallelTitle(title)).toBe(expected)
  })

  it('also handles a subtitle after the parallel title', () => {
    expect(
      splitCatalogTitle('本題 = Main Title : 副題 = Subtitle', null),
    ).toEqual({ title: '本題', subtitle: '副題' })
    expect(splitCatalogTitle('ルリドラゴン = RURIDRAGON 1', null)).toEqual({
      title: 'ルリドラゴン 1',
      subtitle: null,
    })
  })
})

describe('volume separators', () => {
  it.each([
    ['WIND BREAKER. 2', 'WIND BREAKER 2'],
    ['雷雷雷. 1', '雷雷雷 1'],
    ['作品名． 3', '作品名 3'],
    // Periods that belong to the title stay.
    ['Q.E.D. 5', 'Q.E.D. 5'],
    ['のあ先輩はともだち。 2', 'のあ先輩はともだち。 2'],
    ['Dr.STONE 2', 'Dr.STONE 2'],
    ['WIND BREAKER.', 'WIND BREAKER.'],
    // Accepted limitation: a lone period before a volume always reads as the
    // catalog separator, as catalog data cannot tell it from a title's own
    // period. The form shows the result, so the user can fix it.
    ['TITLE. 2', 'TITLE 2'],
  ])('%s → %s', (title, expected) => {
    expect(dropVolumeSeparator(title)).toBe(expected)
  })

  it('also cleans catalog titles on import', () => {
    expect(splitCatalogTitle('WIND BREAKER. 2', null).title).toBe(
      'WIND BREAKER 2',
    )
  })

  it.each([
    ['WIND BREAKER.', 'WIND BREAKER'],
    ['雷雷雷.', '雷雷雷'],
    ['Q.E.D.', 'Q.E.D.'],
    ['のあ先輩はともだち。', 'のあ先輩はともだち。'],
  ])('trailing separator: %s → %s', (work, expected) => {
    expect(dropTrailingSeparator(work)).toBe(expected)
  })
})

describe('volume placement', () => {
  it.each([
    // Full-width or unspaced parallel titles.
    ['ルリドラゴン＝RURIDRAGON 1', null, 'ルリドラゴン 1', null],
    ['ルリドラゴン=RURIDRAGON 1', null, 'ルリドラゴン 1', null],
    ['ルリドラゴン ＝ RURIDRAGON', null, 'ルリドラゴン', null],
    // VOL-style markers become a plain number after the title.
    ['葬送のフリーレン VOL.2', null, '葬送のフリーレン 2', null],
    ['葬送のフリーレン Vol. 6', null, '葬送のフリーレン 6', null],
    ['文豪ストレイドッグス. 02', null, '文豪ストレイドッグス 2', null],
    // A volume after the subtitle moves behind the title.
    ['作品名', '副題 1', '作品名 1', '副題'],
    ['作品名 : 副題 第2巻', null, '作品名 2', '副題'],
    ['作品名', '副題 VOL.3', '作品名 3', '副題'],
    // The title already has the volume: leave the subtitle alone.
    ['作品名 1', '副題 1', '作品名 1', '副題 1'],
    // NARUTO numbers volumes as 巻ノ1, which is kept as printed.
    ['NARUTO 巻ノ1', null, 'NARUTO 巻ノ1', null],
    // openBD writes `NARUTO. 巻ノ1`; the period only separates the volume.
    ['NARUTO. 巻ノ1', null, 'NARUTO 巻ノ1', null],
    ['NARUTO 巻ノ1', '副題 1', 'NARUTO 巻ノ1', '副題 1'],
    ['源氏物語絵巻の一', '副題 1', '源氏物語絵巻の一 1', '副題'],
    ['ナルト 巻ノ一 = NARUTO 1', null, 'ナルト 巻ノ一', null],
    // A subtitle that is only a word stays.
    ['作品名', '始まりの物語', '作品名', '始まりの物語'],
    // Formulas are not parallel titles.
    ['E=mc2', null, 'E=mc2', null],
    ['エネルギー=mc2', null, 'エネルギー=mc2', null],
    ['熱量＝mv2', null, '熱量＝mv2', null],
    ['エネルギー=MC2', null, 'エネルギー=MC2', null],
    // A Latin word before an unspaced `=` makes it one title.
    [
      '機動戦士ガンダムSEED=DESTINY',
      null,
      '機動戦士ガンダムSEED=DESTINY',
      null,
    ],
    // Compatibility characters stay as they are.
    ['機動戦士ガンダムⅢ VOL.2', null, '機動戦士ガンダムⅢ 2', null],
    ['㍿物語 VOL.2', null, '㍿物語 2', null],
    ['作品名 ＶＯＬ．２', null, '作品名 ＶＯＬ．２', null],
    ['作品名 VOL.２', null, '作品名 2', null],
    // `#` is part of a language name, not a volume marker.
    ['C# 7', null, 'C# 7', null],
    ['実践F#', null, '実践F#', null],
    ['作品名 #4', null, '作品名 4', null],
  ])(
    '%s / %s → %s / %s',
    (title, subtitle, expectedTitle, expectedSubtitle) => {
      expect(splitCatalogTitle(title, subtitle)).toEqual({
        title: expectedTitle,
        subtitle: expectedSubtitle,
      })
    },
  )
})
