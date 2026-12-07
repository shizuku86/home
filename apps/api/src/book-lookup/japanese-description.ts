import type { ProviderRecord } from './lookup-types'

const japaneseText = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u

/**
 * Google Books often returns the English edition's blurb for Japanese books
 * (葬送のフリーレン came back in English). For a Japanese book, only a
 * description written in Japanese is used; otherwise it is left empty.
 *
 * A book is Japanese when its title has Japanese characters or its ISBN is in
 * the Japan group (978-4): `NARUTO` and `DRAGON QUEST` have Latin titles.
 */
export function japaneseFirstDescription(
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
