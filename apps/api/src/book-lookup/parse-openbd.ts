import {
  normalizeBookText,
  normalizePublishedDate,
} from '../../../shared/book-text'
import { splitCatalogTitle } from '../../../shared/book-title'
import type { ProviderRecord } from './lookup-types'
import {
  record,
  text,
  array,
  httpsUrl,
  catalogContributors,
  hints,
} from './catalog-values'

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
