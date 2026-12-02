import {
  amazonCoverUrl,
  amazonProductUrlFromIsbn,
  amazonSearchUrl,
  largerGoogleCover,
  normalizeBookText,
  normalizePublisher,
  normalizeContributor,
  normalizeContributors,
  normalizePublishedDate,
  onixContributorRole,
  splitCatalogTitle,
} from '../../shared/book-metadata'
import type { Contributor } from '../../shared/book-metadata'

import type { AuthBindings } from './auth'
import type { SeriesHint } from '../../shared/book-series'

export type MetadataProvider = 'openbd' | 'ndl' | 'google_books'

/** One provider's view of a book. Every field may be missing. */
export interface ProviderRecord {
  source: MetadataProvider
  sourceId: string
  title: string | null
  subtitle: string | null
  publisher: string | null
  publishedDate: string | null
  description: string | null
  coverImageUrl: string | null
  authors: Contributor[]
  /** Raw catalog clues (label, volume, classification) for series inference. */
  seriesHints: SeriesHint[]
}

export type { SeriesHint } from '../../shared/book-series'

export interface BookLookupResult {
  isbn13: string
  title: string
  subtitle: string | null
  publisher: string | null
  publishedDate: string | null
  description: string | null
  coverImageUrl: string | null
  metadataSource: MetadataProvider
  metadataSourceId: string
  amazonUrl: string
  amazonProductUrl: string | null
  authors: Contributor[]
  seriesHints: SeriesHint[]
}

type UnknownRecord = Record<string, unknown>

function record(value: unknown): UnknownRecord {
  return value !== null && typeof value === 'object'
    ? (value as UnknownRecord)
    : {}
}

function text(value: unknown): string | null {
  if (typeof value === 'string' && value.trim()) return value.trim()
  const content = record(value).content
  return typeof content === 'string' && content.trim() ? content.trim() : null
}

/** openBD (ONIX) uses a bare object where a single-element array is expected. */
function array(value: unknown): unknown[] {
  if (Array.isArray(value)) return value
  return value !== null && typeof value === 'object' ? [value] : []
}

function httpsUrl(value: string | null) {
  if (!value) return null
  const url = value.replace(/^http:\/\//, 'https://')
  return url.startsWith('https://') ? url : null
}

/**
 * Catalog entries without any role code are almost always the author.
 * A role written after the name (`山田太郎／訳`) still wins, and an unknown
 * ONIX code stays unknown instead of being guessed.
 */
function catalogContributors(
  entries: { name: string; roleCode: string | null }[],
) {
  return normalizeContributors(
    entries.flatMap(({ name, roleCode }) => {
      const contributor = normalizeContributor(
        name,
        onixContributorRole(roleCode),
      )
      if (!contributor) return []
      return [
        {
          ...contributor,
          role: contributor.role ?? (roleCode ? null : '著者'),
        },
      ]
    }),
  )
}

export function parseOpenBd(
  payload: unknown,
  isbn13: string,
): ProviderRecord | null {
  const item: unknown = Array.isArray(payload) ? payload[0] : null
  if (!item) return null
  const root = record(item)
  const summary = record(root.summary)
  const onix = record(root.onix)
  const descriptive = record(onix.DescriptiveDetail)
  const publishing = record(onix.PublishingDetail)
  const titleElement = record(
    array(record(array(descriptive.TitleDetail)[0]).TitleElement)[0],
  )
  const contributors = array(descriptive.Contributor).map((contributor) => {
    const value = record(contributor)
    return {
      name: text(value.PersonName) ?? text(value.PersonNameInverted) ?? '',
      roleCode: text(array(value.ContributorRole)[0]),
    }
  })
  // The summary lists `姓,名` pairs separated by spaces: `松浦,法子 深谷,歩`.
  const summaryAuthor = text(summary.author)
  const summaryAuthors = summaryAuthor
    ? (summaryAuthor.includes(',')
        ? summaryAuthor.split(/\s+/)
        : [summaryAuthor]
      ).map((name) => ({ name, roleCode: null }))
    : []
  const rawTitle = text(titleElement.TitleText) ?? text(summary.title) ?? ''
  const { title, subtitle } = splitCatalogTitle(
    rawTitle,
    text(titleElement.Subtitle),
  )
  const collection = array(
    record(record(descriptive.Collection).TitleDetail).TitleElement,
  ).map(record)
  const description = array(record(onix.CollateralDetail).TextContent)
    .map((content) => record(content))
    .filter((content) => ['02', '03'].includes(text(content.TextType) ?? ''))
    .map((content) => text(content.Text))
    .find(Boolean)

  return {
    source: 'openbd',
    sourceId: isbn13,
    title: title || null,
    subtitle,
    publisher: normalizeBookText(text(summary.publisher)),
    publishedDate: normalizePublishedDate(
      text(record(array(publishing.PublishingDate)[0]).Date) ??
        text(summary.pubdate),
    ),
    description: description ?? null,
    coverImageUrl: httpsUrl(text(summary.cover)),
    authors: catalogContributors(
      contributors.some((contributor) => contributor.name)
        ? contributors
        : summaryAuthors,
    ),
    seriesHints: hints([
      ['openBDのタイトル原文', rawTitle],
      // ONIX subject scheme 78 is the Japanese C-code. Labelled as a
      // classification so its digits never count as volume evidence.
      ...array(descriptive.Subject)
        .map(record)
        .filter((subject) => text(subject.SubjectSchemeIdentifier) === '78')
        .map((subject): [string, string | null] => [
          'openBDの分類(Cコード)',
          text(subject.SubjectCode),
        ]),
      ['openBDのシリーズ・レーベル', text(summary.series)],
      ['openBDの巻・番号', text(summary.volume)],
      ...collection.flatMap((element): [string, string | null][] => [
        ['openBDのシリーズ・レーベル', text(element.TitleText)],
        ['openBDの巻・番号', text(element.PartNumber)],
        // The label's own numbering (`す-12-01`); a comic's is often blank.
        ['openBDのレーベル番号', text(element.PartNumber)],
      ]),
    ]),
  }
}

function hints(entries: [string, string | null | undefined][]) {
  const seen = new Set<string>()
  return entries.flatMap(([label, raw]) => {
    const value = normalizeBookText(raw)
    const key = `${label}\u0000${value}`
    if (!value || seen.has(key)) return []
    seen.add(key)
    return [{ label, value }]
  })
}

const xmlEntities: Record<string, string> = {
  amp: '&',
  apos: "'",
  gt: '>',
  lt: '<',
  quot: '"',
}

function decodeXml(value: string) {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (entity, name: string) => {
      if (/^#x/i.test(name))
        return String.fromCodePoint(Number.parseInt(name.slice(2), 16))
      if (name.startsWith('#'))
        return String.fromCodePoint(Number.parseInt(name.slice(1), 10))
      return xmlEntities[name.toLowerCase()] ?? entity
    })
}

function xmlValues(xml: string, tag: string) {
  const pattern = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'g')
  return [...xml.matchAll(pattern)]
    .map((match) => normalizeBookText(decodeXml(match[1])))
    .filter((value): value is string => !!value)
}

/** NDL Search OpenSearch (RSS 2.0 + Dublin Core). */
export function parseNdlOpenSearch(
  xml: string,
  isbn13: string,
): ProviderRecord | null {
  const item = xml.match(/<item>([\s\S]*?)<\/item>/)?.[1]
  if (!item) return null
  if (!xmlValues(item, 'dc:identifier').includes(isbn13)) return null
  const rawTitle = xmlValues(item, 'dc:title')[0]
  if (!rawTitle) return null
  const { title, subtitle } = splitCatalogTitle(rawTitle, null)
  return {
    source: 'ndl',
    sourceId: xmlValues(item, 'guid')[0] ?? isbn13,
    title,
    subtitle,
    publisher: xmlValues(item, 'dc:publisher')[0] ?? null,
    publishedDate: normalizePublishedDate(
      xmlValues(item, 'dcterms:issued')[0] ?? xmlValues(item, 'dc:date')[0],
    ),
    description: null,
    coverImageUrl: null,
    authors: catalogContributors(
      xmlValues(item, 'dc:creator').map((name) => ({ name, roleCode: null })),
    ),
    seriesHints: hints([
      ['国会図書館のタイトル原文', rawTitle],
      ...xmlValues(item, 'dcndl:seriesTitle').map((value): [string, string] => [
        '国会図書館のシリーズ・レーベル',
        value,
      ]),
      ...xmlValues(item, 'dcndl:volume').map((value): [string, string] => [
        '国会図書館の巻',
        value,
      ]),
      // NDC 726.1 is comics; the classification tells manga from other books.
      ...ndcSubjects(item).map((value): [string, string] => [
        '国会図書館の分類(NDC)',
        value,
      ]),
    ]),
  }
}

function ndcSubjects(item: string) {
  return [
    ...item.matchAll(
      /<dc:subject\s+xsi:type="dcndl:NDC\d*">([\s\S]*?)<\/dc:subject>/g,
    ),
  ]
    .map((match) => normalizeBookText(decodeXml(match[1])))
    .filter((value): value is string => !!value)
}

export function parseGoogleBooks(
  payload: unknown,
  isbn13: string,
): ProviderRecord | null {
  // `q=isbn:` can return near matches; only accept the exact ISBN-13.
  const item = array(record(payload).items)
    .map(record)
    .find((candidate) =>
      array(record(candidate.volumeInfo).industryIdentifiers).some(
        (identifier) =>
          text(record(identifier).type) === 'ISBN_13' &&
          text(record(identifier).identifier) === isbn13,
      ),
    )
  if (!item) return null
  const volume = record(item.volumeInfo)
  const rawTitle = text(volume.title)
  if (!rawTitle) return null
  const { title, subtitle } = splitCatalogTitle(rawTitle, text(volume.subtitle))

  return {
    source: 'google_books',
    sourceId: text(item.id) ?? isbn13,
    title,
    subtitle,
    publisher: normalizeBookText(text(volume.publisher)),
    publishedDate: normalizePublishedDate(text(volume.publishedDate)),
    description: text(volume.description),
    coverImageUrl: googleCover(volume),
    authors: catalogContributors(
      array(volume.authors)
        .map(text)
        .filter((name): name is string => !!name)
        .map((name) => ({ name, roleCode: null })),
    ),
    seriesHints: [],
  }
}

/**
 * Search results usually only carry a ~128px `thumbnail`; the volume detail
 * endpoint adds `small`/`medium`/`large` when Google has them. The `edge=curl`
 * parameter draws a page-curl effect onto the image, so it is removed.
 */
export function googleCover(volumeInfo: unknown) {
  const links = record(record(volumeInfo).imageLinks)
  const url = [
    'extraLarge',
    'large',
    'medium',
    'small',
    'thumbnail',
    'smallThumbnail',
  ]
    .map((size) => text(links[size]))
    .find(Boolean)
  const cover = httpsUrl(url?.replace(/&edge=curl/g, '') ?? null)
  return cover && largerGoogleCover(cover)
}

/**
 * Amazon's cover for the ISBN when it has one. A missing cover is a 1×1 GIF
 * rather than an error, so only a real JPEG counts.
 */
async function amazonCover(isbn13: string) {
  const url = amazonCoverUrl(isbn13)
  if (!url) return null
  try {
    const response = await get(url)
    if (!response.headers.get('content-type')?.includes('jpeg')) return null
    return (await response.arrayBuffer()).byteLength > 1000 ? url : null
  } catch {
    return null
  }
}

const priority: MetadataProvider[] = ['openbd', 'ndl', 'google_books']

const japaneseText = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u

/**
 * Google Books often returns the English edition's blurb for Japanese books
 * (葬送のフリーレン came back in English). For a Japanese book, only a
 * description written in Japanese is used; otherwise it is left empty.
 *
 * A book is Japanese when its title has Japanese characters or its ISBN is in
 * the Japan group (978-4): `NARUTO` and `DRAGON QUEST` have Latin titles.
 */
function japaneseFirstDescription(
  isbn13: string,
  title: string,
  found: ProviderRecord[],
) {
  const descriptions = found
    .map((value) => value.description)
    .filter((value): value is string => !!value)
  const japanese = japaneseText.test(title) || isbn13.startsWith('9784')
  if (!japanese) return descriptions[0] ?? null
  return descriptions.find(isMostlyJapanese) ?? null
}

/**
 * Japanese prose has kana or kanji in most of its letters. An English blurb
 * that merely quotes the Japanese title (`… 葬送のフリーレン …`) does not.
 */
export function isMostlyJapanese(prose: string) {
  const japanese = prose.match(
    /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/gu,
  )
  const latin = prose.match(/[A-Za-z]/g)
  const j = japanese?.length ?? 0
  const l = latin?.length ?? 0
  return j > 0 && j / (j + l) >= 0.3
}

type OptionalField =
  'publisher' | 'publishedDate' | 'description' | 'coverImageUrl'

/**
 * Fill each field from the highest-priority provider that has it.
 * The title and its subtitle come from the same provider.
 */
export function mergeProviderRecords(
  isbn13: string,
  records: (ProviderRecord | null)[],
): BookLookupResult | null {
  const found = records
    .filter((value): value is ProviderRecord => !!value)
    .sort((a, b) => priority.indexOf(a.source) - priority.indexOf(b.source))
  const primary = found.find((value) => value.title)
  if (!primary?.title) return null
  const first = (key: OptionalField) =>
    found.map((value) => value[key]).find(Boolean) ?? null

  return {
    isbn13,
    title: primary.title,
    subtitle: primary.subtitle,
    publisher: normalizePublisher(first('publisher')),
    publishedDate: first('publishedDate'),
    description: japaneseFirstDescription(isbn13, primary.title, found),
    coverImageUrl: first('coverImageUrl'),
    metadataSource: primary.source,
    metadataSourceId: primary.sourceId,
    amazonUrl: amazonSearchUrl(isbn13),
    amazonProductUrl: amazonProductUrlFromIsbn(isbn13),
    authors: found.find((value) => value.authors.length > 0)?.authors ?? [],
    seriesHints: found.flatMap((value) => value.seriesHints),
  }
}

const userAgent = 'shizuku86-home-library (+https://home.shizuku86.com)'

async function get(url: string) {
  const response = await fetch(url, {
    headers: { 'User-Agent': userAgent },
    signal: AbortSignal.timeout(5_000),
  })
  if (!response.ok)
    throw new Error(`Metadata provider returned ${response.status}`)
  return response
}

export async function lookupBook(
  isbn13: string,
  env: AuthBindings,
): Promise<BookLookupResult | null> {
  const isbn = encodeURIComponent(isbn13)
  const providers: Promise<ProviderRecord | null>[] = [
    get(`https://api.openbd.jp/v1/get?isbn=${isbn}`)
      .then((response) => response.json())
      .then((payload) => parseOpenBd(payload, isbn13)),
    get(`https://ndlsearch.ndl.go.jp/api/opensearch?isbn=${isbn}&cnt=1`)
      .then((response) => response.text())
      .then((xml) => parseNdlOpenSearch(xml, isbn13)),
  ]
  const googleKey = env.GOOGLE_BOOKS_API_KEY
  if (googleKey) {
    const key = `key=${encodeURIComponent(googleKey)}`
    providers.push(
      get(`https://www.googleapis.com/books/v1/volumes?q=isbn:${isbn}&${key}`)
        .then((response) => response.json())
        .then(async (payload) => {
          const found = parseGoogleBooks(payload, isbn13)
          if (!found) return null
          // The detail endpoint has larger covers; keep the thumbnail if it fails.
          const detail = await get(
            `https://www.googleapis.com/books/v1/volumes/${encodeURIComponent(found.sourceId)}?${key}`,
          )
            .then((response) => response.json())
            .catch(() => null)
          const larger = googleCover(record(detail).volumeInfo)
          return larger ? { ...found, coverImageUrl: larger } : found
        }),
    )
  }
  const amazon = amazonCover(isbn13)
  // A failing provider must not block the others or manual entry.
  const results = await Promise.allSettled(providers)
  const merged = mergeProviderRecords(
    isbn13,
    results.map((result) =>
      result.status === 'fulfilled' ? result.value : null,
    ),
  )
  if (!merged) return null
  // Amazon's covers are sharper than the catalogs' scans.
  const cover = await amazon
  return cover ? { ...merged, coverImageUrl: cover } : merged
}
