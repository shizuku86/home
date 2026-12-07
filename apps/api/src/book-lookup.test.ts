import { afterEach, describe, expect, it, vi } from 'vitest'

import { lookupBook } from './book-lookup'
import { isMostlyJapanese } from './book-lookup/japanese-description'
import type { ProviderRecord } from './book-lookup/lookup-types'
import { mergeProviderRecords } from './book-lookup/merge-records'
import { googleCover, parseGoogleBooks } from './book-lookup/parse-google-books'
import { parseNdlOpenSearch } from './book-lookup/parse-ndl'
import { parseOpenBd } from './book-lookup/parse-openbd'

// Trimmed from the real openBD response for 9784798163086.
const openBd = [
  {
    summary: {
      isbn: '9784798163086',
      title: 'LINE公式アカウント集客・販促ガイド : コストゼロでも効果が出る!',
      publisher: '翔泳社',
      pubdate: '202002',
      cover: '',
      author: '松浦,法子 深谷,歩',
    },
    onix: {
      DescriptiveDetail: {
        TitleDetail: {
          TitleType: '01',
          TitleElement: {
            TitleElementLevel: '01',
            TitleText: {
              content:
                'LINE公式アカウント集客・販促ガイド : コストゼロでも効果が出る!',
            },
          },
        },
        Contributor: [
          { ContributorRole: [], PersonName: { content: '松浦, 法子' } },
          { ContributorRole: [], PersonName: { content: '深谷, 歩' } },
        ],
      },
      PublishingDetail: { PublishingDate: [{ Date: '202002' }] },
      CollateralDetail: {},
    },
  },
]

// Trimmed from the real NDL Search OpenSearch response for 9784101010014.
const ndl = `<rss><channel><item>
  <title>吾輩は猫である</title>
  <guid isPermaLink="true">https://ndlsearch.ndl.go.jp/books/R100000136-I1970586434858805906</guid>
  <dc:title>吾輩は猫である</dc:title>
  <dc:creator>夏目, 漱石</dc:creator>
  <dc:publisher>新潮社</dc:publisher>
  <dc:date xsi:type="dcterms:W3CDTF">2003</dc:date>
  <dcterms:issued>2003.6</dcterms:issued>
  <dcndl:seriesTitle>新潮文庫 ; な-1-1</dcndl:seriesTitle>
  <dc:identifier xsi:type="dcndl:ISBN">9784101010014</dc:identifier>
  <dc:subject xsi:type="dcndl:NDC9">913.6</dc:subject>
</item></channel></rss>`

describe('parseOpenBd', () => {
  it('splits catalog names, subtitles, and compact dates', () => {
    expect(parseOpenBd(openBd, '9784798163086')).toEqual({
      source: 'openbd',
      sourceId: '9784798163086',
      title: 'LINE公式アカウント集客・販促ガイド',
      subtitle: 'コストゼロでも効果が出る!',
      publisher: '翔泳社',
      publishedDate: '2020-02',
      description: null,
      coverImageUrl: null,
      // openBD often omits role codes; such entries are treated as authors.
      authors: [
        { name: '松浦法子', role: '著者' },
        { name: '深谷歩', role: '著者' },
      ],
      seriesHints: [
        {
          label: 'openBDのタイトル原文',
          value:
            'LINE公式アカウント集客・販促ガイド : コストゼロでも効果が出る!',
        },
      ],
    })
  })

  it('keeps label and volume clues for series inference', () => {
    // Trimmed from the real openBD response for 9784098540877.
    const payload = structuredClone(openBd)
    payload[0].summary = {
      ...payload[0].summary,
      title: "ミハルの戦場 = MIHARU'S SEAT OF WAR. 1",
      series: 'マンガワンコミックス',
      volume: '',
    } as never
    payload[0].onix.DescriptiveDetail = {
      ...payload[0].onix.DescriptiveDetail,
      TitleDetail: {
        TitleType: '01',
        TitleElement: {
          TitleElementLevel: '01',
          TitleText: { content: "ミハルの戦場 = MIHARU'S SEAT OF WAR. 1" },
        },
      },
      Collection: {
        CollectionType: '10',
        TitleDetail: {
          TitleType: '01',
          TitleElement: [
            {
              TitleElementLevel: '02',
              PartNumber: '',
              TitleText: { content: 'マンガワンコミックス' },
            },
          ],
        },
      },
    } as never
    expect(parseOpenBd(payload, '9784098540877')?.seriesHints).toEqual([
      {
        label: 'openBDのタイトル原文',
        value: "ミハルの戦場 = MIHARU'S SEAT OF WAR. 1",
      },
      { label: 'openBDのシリーズ・レーベル', value: 'マンガワンコミックス' },
    ])
  })

  it('maps ONIX roles and keeps life dates out of names', () => {
    const payload = structuredClone(openBd)
    payload[0].onix.DescriptiveDetail.Contributor = [
      {
        ContributorRole: ['A01'] as never[],
        PersonName: { content: '夏目, 漱石, 1867-1916' },
      },
      {
        ContributorRole: ['B06'] as never[],
        PersonName: { content: 'Smith, John' },
      },
      {
        ContributorRole: ['Z99'] as never[],
        PersonName: { content: '未知の役割' },
      },
      {
        ContributorRole: [],
        PersonName: { content: '鈴木一郎／訳' },
      },
    ]
    expect(parseOpenBd(payload, '9784798163086')?.authors).toEqual([
      { name: '夏目漱石', role: '著者' },
      { name: 'John Smith', role: '訳者' },
      { name: '未知の役割', role: null },
      { name: '鈴木一郎', role: '訳者' },
    ])
  })

  it('turns a slash between family and given names into a space', () => {
    const payload = structuredClone(openBd)
    payload[0].onix.DescriptiveDetail.Contributor = [
      { ContributorRole: [], PersonName: { content: '山田／文' } },
      {
        ContributorRole: ['A01'] as never[],
        PersonName: { content: '田中／卓志' },
      },
      {
        ContributorRole: ['A01'] as never[],
        PersonName: { content: '佐藤／作' },
      },
      { ContributorRole: [], PersonName: { content: '李／訳' } },
    ]
    expect(parseOpenBd(payload, '9784798163086')?.authors).toEqual([
      { name: '山田 文', role: '著者' },
      { name: '田中 卓志', role: '著者' },
      { name: '佐藤 作', role: '著者' },
      { name: '李', role: '訳者' },
    ])
  })

  it('falls back to the summary author list', () => {
    const payload = structuredClone(openBd)
    payload[0].onix.DescriptiveDetail.Contributor = []
    expect(parseOpenBd(payload, '9784798163086')?.authors).toEqual([
      { name: '松浦法子', role: '著者' },
      { name: '深谷歩', role: '著者' },
    ])
  })

  it('returns null for unknown ISBNs', () => {
    expect(parseOpenBd([null], '9784798163086')).toBeNull()
  })
})

describe('parseNdlOpenSearch', () => {
  it('reads Dublin Core fields from the first matching item', () => {
    expect(parseNdlOpenSearch(ndl, '9784101010014')).toEqual({
      source: 'ndl',
      sourceId:
        'https://ndlsearch.ndl.go.jp/books/R100000136-I1970586434858805906',
      title: '吾輩は猫である',
      subtitle: null,
      publisher: '新潮社',
      publishedDate: '2003-06',
      description: null,
      coverImageUrl: null,
      authors: [{ name: '夏目漱石', role: '著者' }],
      seriesHints: [
        { label: '国会図書館のタイトル原文', value: '吾輩は猫である' },
        {
          label: '国会図書館のシリーズ・レーベル',
          value: '新潮文庫 ; な-1-1',
        },
        { label: '国会図書館の分類(NDC)', value: '913.6' },
      ],
    })
  })

  it('decodes entities and ignores items for another ISBN', () => {
    const escaped = ndl.replace(
      '<dc:title>吾輩は猫である</dc:title>',
      '<dc:title>A &amp; B &#x3042;</dc:title>',
    )
    expect(parseNdlOpenSearch(escaped, '9784101010014')?.title).toBe('A & B あ')
    expect(parseNdlOpenSearch(ndl, '9784798163086')).toBeNull()
    expect(parseNdlOpenSearch('<rss></rss>', '9784101010014')).toBeNull()
  })
})

function googleVolume(id: string, isbn13: string, title: string) {
  return {
    id,
    volumeInfo: {
      title,
      industryIdentifiers: [
        { type: 'ISBN_10', identifier: '4101010013' },
        { type: 'ISBN_13', identifier: isbn13 },
      ],
      authors: ['夏目漱石'],
      publishedDate: '2003-06-01',
      imageLinks: { thumbnail: 'http://books.google.com/cover' },
    },
  }
}

describe('parseGoogleBooks', () => {
  it('upgrades cover URLs to HTTPS', () => {
    const record = parseGoogleBooks(
      { items: [googleVolume('google-id', '9784101010014', '吾輩は猫である')] },
      '9784101010014',
    )
    expect(record?.coverImageUrl).toBe('https://books.google.com/cover')
    expect(record?.publishedDate).toBe('2003-06-01')
    expect(record?.authors).toEqual([{ name: '夏目漱石', role: '著者' }])
  })

  it('skips near matches and uses the item with the exact ISBN-13', () => {
    const record = parseGoogleBooks(
      {
        items: [
          googleVolume('other', '9784003101018', '別の版'),
          googleVolume('match', '9784101010014', '吾輩は猫である'),
        ],
      },
      '9784101010014',
    )
    expect(record?.sourceId).toBe('match')
    expect(record?.title).toBe('吾輩は猫である')
  })

  it('returns null when no item has the ISBN-13', () => {
    expect(
      parseGoogleBooks(
        { items: [googleVolume('other', '9784003101018', '別の版')] },
        '9784101010014',
      ),
    ).toBeNull()
  })
})

describe('googleCover', () => {
  it('prefers the largest image and drops the page-curl effect', () => {
    expect(
      googleCover({
        imageLinks: {
          thumbnail: 'http://books.google.com/t?id=x&zoom=1&edge=curl',
          medium: 'http://books.google.com/m?id=x&zoom=3&edge=curl&source=gbs',
        },
      }),
    ).toBe('https://books.google.com/m?id=x&zoom=3&source=gbs')
    expect(googleCover({})).toBeNull()
  })
})

const empty: Omit<ProviderRecord, 'source' | 'sourceId'> = {
  title: null,
  subtitle: null,
  publisher: null,
  publishedDate: null,
  description: null,
  coverImageUrl: null,
  authors: [],
  seriesHints: [],
}

describe('description language', () => {
  const record = (description: string, source: 'openbd' | 'google_books') => ({
    ...empty,
    source,
    sourceId: source,
    title: source === 'openbd' ? '葬送のフリーレン 1' : null,
    description,
  })

  it('drops an English blurb for a Japanese book', () => {
    expect(
      mergeProviderRecords('9784091294264', [
        record('', 'openbd'),
        record('An elf mage outlives her party…', 'google_books'),
      ])?.description,
    ).toBeNull()
  })

  it('prefers a Japanese description from any provider', () => {
    expect(
      mergeProviderRecords('9784091294264', [
        record('', 'openbd'),
        record('An elf mage…', 'google_books'),
        {
          ...record('', 'google_books'),
          source: 'ndl',
          description: '魔王を倒した勇者一行の後日譚。',
        },
      ])?.description,
    ).toBe('魔王を倒した勇者一行の後日譚。')
  })

  it('drops an English blurb that only quotes the Japanese title', () => {
    expect(
      mergeProviderRecords('9784091294264', [
        record('', 'openbd'),
        record(
          'The bestselling fantasy manga 葬送のフリーレン follows an elf mage after the demon king falls.',
          'google_books',
        ),
      ])?.description,
    ).toBeNull()
  })

  it('keeps Japanese prose that mentions Latin names', () => {
    expect(
      isMostlyJapanese(
        'エルフの魔法使いフリーレンは、勇者ヒンメルたちと魔王を倒した。TVアニメ化もされた話題作。',
      ),
    ).toBe(true)
  })

  it('keeps an English description for an English book', () => {
    expect(
      mergeProviderRecords('9780000000002', [
        { ...record('A story.', 'google_books'), title: 'English Book' },
      ])?.description,
    ).toBe('A story.')
  })

  it('treats a Latin title with a Japanese ISBN as a Japanese book', () => {
    // NARUTO, DRAGON QUEST: Latin titles from Japanese publishers (978-4).
    expect(
      mergeProviderRecords('9784088728407', [
        {
          ...record('Naruto is a young ninja who…', 'google_books'),
          title: 'NARUTO 1',
        },
      ])?.description,
    ).toBeNull()
    expect(
      mergeProviderRecords('9784088710716', [
        {
          ...record('ボルトの新たな物語が始まる。', 'google_books'),
          title: 'BORUTO 1',
        },
      ])?.description,
    ).toBe('ボルトの新たな物語が始まる。')
  })
})

describe('mergeProviderRecords', () => {
  it('fills each missing field from the next provider', () => {
    const merged = mergeProviderRecords('9784101010014', [
      {
        ...empty,
        source: 'google_books',
        sourceId: 'g',
        title: 'Google title',
        description: '説明',
        coverImageUrl: 'https://books.google.com/cover',
        authors: [{ name: 'Google 著者', role: '著者' }],
      },
      {
        ...empty,
        source: 'openbd',
        sourceId: '9784101010014',
        title: '吾輩は猫である',
      },
      null,
      {
        ...empty,
        source: 'ndl',
        sourceId: 'n',
        title: '吾輩は猫である',
        publisher: '新潮社',
        publishedDate: '2003-06',
        authors: [{ name: '夏目漱石', role: null }],
        seriesHints: [{ label: '国会図書館の巻', value: '1' }],
      },
    ])
    expect(merged).toEqual({
      isbn13: '9784101010014',
      title: '吾輩は猫である',
      subtitle: null,
      publisher: '新潮社',
      publishedDate: '2003-06',
      description: '説明',
      coverImageUrl: 'https://books.google.com/cover',
      metadataSource: 'openbd',
      metadataSourceId: '9784101010014',
      amazonUrl: 'https://www.amazon.co.jp/s?k=9784101010014',
      amazonProductUrl: 'https://www.amazon.co.jp/dp/4101010013/',
      authors: [{ name: '夏目漱石', role: null }],
      seriesHints: [{ label: '国会図書館の巻', value: '1' }],
    })
  })

  it('returns null when no provider has a title', () => {
    expect(
      mergeProviderRecords('9784101010014', [
        { ...empty, source: 'openbd', sourceId: 'x', publisher: '新潮社' },
      ]),
    ).toBeNull()
  })
})

describe('lookupBook', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('queries providers in parallel and survives a failing provider', async () => {
    const fetchMock = vi.fn((url: string) => {
      if (url.startsWith('https://api.openbd.jp/'))
        return Promise.reject(new Error('network'))
      if (url.startsWith('https://ndlsearch.ndl.go.jp/'))
        return Promise.resolve(new Response(ndl))
      return Promise.resolve(new Response('{}', { status: 500 }))
    })
    vi.stubGlobal('fetch', fetchMock)
    const result = await lookupBook('9784101010014', {} as never)
    expect(result?.metadataSource).toBe('ndl')
    expect(result?.authors).toEqual([{ name: '夏目漱石', role: '著者' }])
    // Google Books is only called when its API key is configured; Amazon
    // is asked for the cover.
    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(result?.coverImageUrl).toBeNull()
  })

  it("uses Amazon's cover when Amazon has one", async () => {
    const cover = new Uint8Array(5000)
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        if (url.startsWith('https://ndlsearch.ndl.go.jp/'))
          return Promise.resolve(new Response(ndl))
        if (url.startsWith('https://images-na.ssl-images-amazon.com/'))
          return Promise.resolve(
            new Response(cover, { headers: { 'Content-Type': 'image/jpeg' } }),
          )
        return Promise.reject(new Error('network'))
      }),
    )
    const result = await lookupBook('9784101010014', {} as never)
    expect(result?.coverImageUrl).toBe(
      'https://images-na.ssl-images-amazon.com/images/P/4101010013.09.LZZZZZZZ.jpg',
    )
  })

  it('ignores the 1×1 image Amazon sends for a missing cover', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        if (url.startsWith('https://ndlsearch.ndl.go.jp/'))
          return Promise.resolve(new Response(ndl))
        if (url.startsWith('https://images-na.ssl-images-amazon.com/'))
          return Promise.resolve(
            new Response(new Uint8Array(43), {
              headers: { 'Content-Type': 'image/gif' },
            }),
          )
        return Promise.reject(new Error('network'))
      }),
    )
    const result = await lookupBook('9784101010014', {} as never)
    expect(result?.coverImageUrl).toBeNull()
  })
})
