/**
 * Normalization shared by book lookup, registration, and editing.
 *
 * Provider data (openBD, NDL Search, Google Books) arrives in library-catalog
 * formats such as `夏目, 漱石, 1867-1916`, `200306`, or `Title : Subtitle`.
 * These helpers turn it into the display form stored in D1.
 */

// Titles may legitimately start or end with `/`, `・`, or `:` (`/dev/null入門`),
// so general text only loses list separators.
const textEdges = /^[\s,、，;；]+|[\s,、，;；]+$/g
/** A Japanese character (kanji, kana and their marks). */
export const cjk =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー々〆]/u

/** Collapses whitespace and trims `edges`; null when nothing is left. */
export function normalizeWith(value: string | null | undefined, edges: RegExp) {
  if (value == null) return null
  const text = value.replace(/\s+/g, ' ').trim().replace(edges, '').trim()
  return text || null
}

/**
 * Trim, collapse whitespace, and drop stray leading/trailing commas.
 * For publishers, series, volumes, and tags, where an edge comma is never part
 * of the name. `\s` already matches the ideographic space (U+3000).
 */
export function normalizeBookText(value: string | null | undefined) {
  return normalizeWith(value, textEdges)
}

/**
 * A book's number within its label as written on the spine: `す-12-01`,
 * `KCA437-1`, `15706`. Full-width letters and digits become half-width, and
 * a catalog's trailing note (`Cし-7-3. [このミス大賞]`) is dropped.
 */
export function normalizeLabelNumber(value: string | null | undefined) {
  const text = normalizeBookText(value)
    ?.normalize('NFKC')
    .replace(/[\s.,]*[[(（［].*$/, '')
    .replace(/[\s.,;:]+$/, '')
    .trim()
  return text || null
}

/**
 * Former names and spellings of a publisher, mapped to the current one, so
 * the list can be filtered by one name. Matched after NFKC and without
 * `株式会社`, so `ＫＡＤＯＫＡＷＡ` and `株式会社KADOKAWA` need no entry.
 */
const publisherAliases: Partial<Record<string, string>> = {
  kadokawa: 'KADOKAWA',
  角川書店: 'KADOKAWA',
  角川グループパブリッシング: 'KADOKAWA',
  角川グループホールディングス: 'KADOKAWA',
  角川学芸出版: 'KADOKAWA',
  角川マガジンズ: 'KADOKAWA',
}

/** A publisher's name, written one way: `ＫＡＤＯＫＡＷＡ` becomes `KADOKAWA`. */
export function normalizePublisher(value: string | null | undefined) {
  const text = normalizeBookText(value?.normalize('NFKC'))
  if (!text) return null
  const bare = text.replace(/^株式会社\s*|\s*株式会社$/g, '').trim() || text
  return publisherAliases[bare.toLowerCase()] ?? publisherAliases[bare] ?? bare
}

/** Titles keep every symbol (`;SELECT入門`); only whitespace is tidied. */
export function normalizeTitleText(value: string | null | undefined) {
  return normalizeWith(value, /^\s+|\s+$/g)
}

/** `200306` → `2003-06`, `2003.6` → `2003-06`, `2003年6月15日` → `2003-06-15`. */
export function normalizePublishedDate(value: string | null | undefined) {
  const text = normalizeBookText(value)
  if (!text) return null
  const pad = (part: string) => part.padStart(2, '0')
  const compact = text.match(/^(\d{4})(\d{2})(\d{2})?$/)
  if (compact) {
    const [, year, month, day] = compact
    if (month === '00') return year
    return day && day !== '00' ? `${year}-${month}-${day}` : `${year}-${month}`
  }
  const parts = text.match(
    /^(\d{4})(?:\s*[-./年]\s*(\d{1,2})(?:\s*[-./月]\s*(\d{1,2})日?)?月?)?(?:T.*)?$/,
  )
  if (parts) {
    const [, year, month, day] = parts
    if (!month) return year
    return day ? `${year}-${pad(month)}-${pad(day)}` : `${year}-${pad(month)}`
  }
  return text
}
