import { describe, expect, it } from 'vitest'

import {
  amazonCoverUrl,
  largerGoogleCover,
  amazonProductUrlFromIsbn,
  dropParallelTitle,
  dropTrailingSeparator,
  dropVolumeSeparator,
  isbn13ToIsbn10,
  normalizeBookText,
  normalizePublisher,
  normalizeContributor,
  normalizeContributors,
  normalizePublishedDate,
  normalizeTitleText,
  splitCatalogTitle,
  amazonLinkState,
} from './book-metadata'

describe('normalizeContributor', () => {
  it.each([
    // openBD / NDL catalog forms observed for real ISBNs.
    ['夏目, 漱石, 1867-1916', null, '夏目漱石', null],
    ['夏目,漱石,1867-1916', null, '夏目漱石', null],
    ['松浦, 法子', null, '松浦法子', null],
    ['仙塲, 大也', '著者', '仙塲大也', '著者'],
    ['Smith, John', null, 'John Smith', null],
    ['村上 春樹 (1949-)', null, '村上 春樹', null],
    ['山田　太郎', null, '山田 太郎', null],
    ['  ,山田太郎、 ', null, '山田太郎', null],
    ['山田太郎／訳', null, '山田太郎', '訳者'],
    ['山田太郎 著', null, '山田太郎', '著者'],
    ['山田太郎/イラスト', '著者', '山田太郎', '著者'],
    ['山田太郎／キャラクター原案', null, '山田太郎', 'キャラクター原案'],
    ['山田太郎／脚本', null, '山田太郎', '脚本'],
    // A slash between family and given names becomes a half-width space.
    ['田中／卓志', '著者', '田中 卓志', '著者'],
    ['鯨井/あめ', null, '鯨井 あめ', null],
    ['田中／卓志／訳', null, '田中 卓志', '訳者'],
    ['AC/DC', null, 'AC/DC', null],
    // A one-character given name that is also a role word stays a name
    // when the catalog gives the role apart.
    ['山田／文', '著者', '山田 文', '著者'],
    ['佐藤/作', '著者', '佐藤 作', '著者'],
    ['山田太郎／訳', '訳者', '山田太郎', '訳者'],
    ['山田／文', null, '山田 文', null],
    ['山田太郎／作', null, '山田太郎', '著者'],
    ['李／訳', '訳者', '李', '訳者'],
    ['呉／編', null, '呉', '編者'],
  ])('%s → %s', (name, role, expectedName, expectedRole) => {
    expect(normalizeContributor(name, role)).toEqual({
      name: expectedName,
      role: expectedRole,
    })
  })

  it('keeps names that merely end with a role character', () => {
    expect(normalizeContributor('鈴木作')).toEqual({
      name: '鈴木作',
      role: null,
    })
  })

  it('gives the same name when normalized again', () => {
    for (const [name, role] of [
      ['山田／文', null],
      ['山田／文', '著者'],
      ['田中／卓志', null],
      ['李／訳', '訳者'],
    ] as const) {
      const once = normalizeContributor(name, role)
      expect(once).not.toBeNull()
      expect(normalizeContributor(once!.name, once!.role)).toEqual(once)
    }
  })

  it('drops empty names', () => {
    expect(normalizeContributor(' , 、 ')).toBeNull()
  })
})

describe('normalizeContributors', () => {
  it('splits nothing, dedupes, and drops blanks', () => {
    expect(
      normalizeContributors([
        { name: '夏目, 漱石', role: '著者' },
        { name: '夏目漱石', role: '著者' },
        { name: ' ' },
        { name: '鈴木一郎', role: '訳者' },
      ]),
    ).toEqual([
      { name: '夏目漱石', role: '著者' },
      { name: '鈴木一郎', role: '訳者' },
    ])
  })
})

describe('normalizePublishedDate', () => {
  it.each([
    ['200306', '2003-06'],
    ['20030615', '2003-06-15'],
    ['20030600', '2003-06'],
    ['200300', '2003'],
    ['2003.6', '2003-06'],
    ['2003年6月15日', '2003-06-15'],
    ['2003年06月', '2003-06'],
    ['2003-06-15T00:00:00Z', '2003-06-15'],
    ['2003', '2003'],
    ['平成15年', '平成15年'],
    ['', null],
  ])('%s → %s', (input, expected) => {
    expect(normalizePublishedDate(input)).toBe(expected)
  })
})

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

describe('normalizeBookText', () => {
  it('collapses whitespace and strips stray separators', () => {
    expect(normalizeBookText('  新潮社， ')).toBe('新潮社')
    expect(normalizeBookText('吾輩は　猫である')).toBe('吾輩は 猫である')
    expect(normalizeBookText('   ')).toBeNull()
    expect(normalizeBookText(null)).toBeNull()
  })

  it('keeps symbols that can be part of a name', () => {
    expect(normalizeBookText('/dev/null入門')).toBe('/dev/null入門')
    expect(normalizeBookText('ハロー・')).toBe('ハロー・')
    expect(normalizeBookText('：序章')).toBe('：序章')
  })
})

describe('normalizeTitleText', () => {
  it('only tidies whitespace, keeping edge commas and semicolons', () => {
    expect(normalizeTitleText('  ;SELECT入門  ')).toBe(';SELECT入門')
    expect(normalizeTitleText('それでも、')).toBe('それでも、')
    expect(normalizeTitleText(',')).toBe(',')
    expect(normalizeTitleText('吾輩は　猫である')).toBe('吾輩は 猫である')
    expect(normalizeTitleText(' 　 ')).toBeNull()
  })
})

describe('Amazon URLs from ISBN', () => {
  it.each([
    ['9784101010014', '4101010013'],
    ['9784297127831', '4297127830'],
    ['9780306406157', '0306406152'],
    ['9781566199094', '1566199093'],
    ['9780804429573', '080442957X'],
  ])('%s → ISBN-10 %s', (isbn13, isbn10) => {
    expect(isbn13ToIsbn10(isbn13)).toBe(isbn10)
    expect(amazonProductUrlFromIsbn(isbn13)).toBe(
      `https://www.amazon.co.jp/dp/${isbn10}/`,
    )
  })

  it('has no ISBN-10 for 979 prefixes', () => {
    expect(isbn13ToIsbn10('9791234567896')).toBeNull()
    expect(amazonProductUrlFromIsbn('9791234567896')).toBeNull()
  })
})

describe('normalizePublisher', () => {
  it.each([
    ['ＫＡＤＯＫＡＷＡ', 'KADOKAWA'],
    ['株式会社KADOKAWA', 'KADOKAWA'],
    ['角川グループパブリッシング', 'KADOKAWA'],
    ['角川グループホールディングス', 'KADOKAWA'],
    ['集英社', '集英社'],
    ['  ', null],
  ])('%s → %s', (input, expected) => {
    expect(normalizePublisher(input)).toBe(expected)
  })
})

describe('cover URLs', () => {
  it('builds Amazon covers from 978 ISBNs only', () => {
    expect(amazonCoverUrl('9784088844152')).toBe(
      'https://images-na.ssl-images-amazon.com/images/P/4088844157.09.LZZZZZZZ.jpg',
    )
    expect(amazonCoverUrl('9791234567896')).toBeNull()
    expect(amazonCoverUrl(null)).toBeNull()
  })

  it('asks Google Books for a larger cover once', () => {
    const url =
      'https://books.google.com/books/content?id=x&printsec=frontcover&img=1&zoom=1&source=gbs_api'
    expect(largerGoogleCover(url)).toBe(`${url}&fife=w800`)
    expect(largerGoogleCover(`${url}&fife=w800`)).toBe(`${url}&fife=w800`)
    expect(largerGoogleCover('https://cover.openbd.jp/1.jpg')).toBe(
      'https://cover.openbd.jp/1.jpg',
    )
  })
})

describe('amazonLinkState', () => {
  it("tells the ISBN's own page from another product's", () => {
    const isbn = '9784088850764'
    expect(
      amazonLinkState(isbn, 'https://www.amazon.co.jp/dp/4088850769/'),
    ).toBe('isbn')
    // BORUTO 8's Kindle edition.
    expect(
      amazonLinkState(isbn, 'https://www.amazon.co.jp/dp/B0GLL2LF5D/'),
    ).toBe('other')
    expect(amazonLinkState(isbn, null)).toBe('none')
    expect(
      amazonLinkState(null, 'https://www.amazon.co.jp/dp/4088850769/'),
    ).toBe('other')
  })
})
