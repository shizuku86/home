import {
  normalizeBookText,
  normalizePublishedDate,
} from '../../../shared/book-text'
import { splitCatalogTitle } from '../../../shared/book-title'
import type { ProviderRecord } from './lookup-types'
import { catalogContributors, hints } from './catalog-values'
import { xmlValues, decodeXml } from './xml-values'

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
