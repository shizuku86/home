import { normalizeBookText } from './book-text'
import type { Contributor } from './book-contributors'

/** A raw catalog clue (label, volume, classification) for series inference. */
export interface SeriesHint {
  label: string
  value: string
}

export interface SeriesInput {
  title: string
  subtitle: string | null
  publisher: string | null
  authors: Contributor[]
  seriesHints: SeriesHint[]
  /** Four-digit C-code from the price barcode, when already scanned. */
  cCode: string | null
  /** Series names the user already has, so a suggestion reuses their spelling. */
  existingSeries: string[]
}

export interface SeriesSuggestion {
  seriesName: string | null
  volumeNumber: string | null
}

/** Compare text ignoring width, case, and spacing. */
function comparable(value: string) {
  return value.normalize('NFKC').toLowerCase().replace(/\s+/g, '')
}

const kanjiDigits: Record<string, number> = {
  〇: 0,
  一: 1,
  二: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9,
}
const kanjiUnits: Record<string, number> = { 十: 10, 百: 100, 千: 1000 }

/** `十二` → 12, `二〇二` → 202. */
export function kanjiNumber(value: string) {
  if ([...value].every((char) => char in kanjiDigits)) {
    return Number([...value].map((char) => kanjiDigits[char]).join(''))
  }
  let total = 0
  let digit = 0
  for (const char of value) {
    if (char in kanjiDigits) digit = kanjiDigits[char]
    else {
      total += (digit || 1) * kanjiUnits[char]
      digit = 0
    }
  }
  return total + digit
}

function numbersIn(texts: string[]) {
  const numbers = new Set<number>()
  for (const text of texts) {
    const normalized = text.normalize('NFKC')
    for (const match of normalized.matchAll(/\d+/g))
      numbers.add(Number(match[0]))
    for (const match of normalized.matchAll(/[〇一二三四五六七八九十百千]+/g))
      numbers.add(kanjiNumber(match[0]))
  }
  return numbers
}

const namedVolumes = new Set(['上', '中', '下', '前', '後'])

/**
 * Author marks in bunko labels (`新潮文庫 ; な-1-1`) are shelf codes, not
 * volume numbers, so they never count as evidence for a number.
 */
function withoutAuthorMarks(value: string) {
  return value.normalize('NFKC').replace(/[\p{L}\d]+(?:-\d+)+/gu, ' ')
}

/**
 * Keep only answers grounded in the catalog data: the series name must appear
 * in the sources, and the volume number must appear as a number in the title,
 * an explicit volume field, or a label's serial number. Anything else is
 * dropped rather than guessed. The user's existing series only decide the
 * spelling of a name that is already grounded.
 */
export function groundSuggestion(
  input: SeriesInput,
  suggestion: SeriesSuggestion,
): SeriesSuggestion {
  // Classification codes (NDC 726.1) are not evidence for a name or a volume.
  const hints = input.seriesHints.filter((hint) => !hint.label.includes('分類'))
  const sources = [
    input.title,
    input.subtitle ?? '',
    ...hints.map((hint) => hint.value),
  ]
  const haystack = comparable(sources.join('\n'))
  // Author marks can appear in any field, including explicit volume fields.
  const numberSources = [
    input.title,
    input.subtitle ?? '',
    ...hints.map((hint) => withoutAuthorMarks(hint.value)),
  ]

  const name = normalizeBookText(suggestion.seriesName)
  const grounded = name && haystack.includes(comparable(name)) ? name : null
  const seriesName = grounded
    ? (input.existingSeries.find(
        (series) => comparable(series) === comparable(grounded),
      ) ?? grounded)
    : null

  const volume = normalizeBookText(suggestion.volumeNumber)?.normalize('NFKC')
  let volumeNumber: string | null = null
  if (volume && /^\d+$/.test(volume)) {
    const number = Number(volume)
    if (number > 0 && numbersIn(numberSources).has(number))
      volumeNumber = String(number)
  } else if (volume && namedVolumes.has(volume) && haystack.includes(volume)) {
    volumeNumber = volume
  }

  return { seriesName, volumeNumber }
}
