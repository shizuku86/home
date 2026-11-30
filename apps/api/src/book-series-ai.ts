import Anthropic from '@anthropic-ai/sdk'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import { z } from 'zod'

import { normalizeBookText } from '../../shared/book-metadata'
import type { Contributor } from '../../shared/book-metadata'

import type { SeriesHint } from './book-lookup'

export interface SeriesBindings {
  ANTHROPIC_API_KEY?: string
}

export interface SeriesInput {
  title: string
  subtitle: string | null
  publisher: string | null
  authors: Contributor[]
  seriesHints: SeriesHint[]
  /** Four-digit C-code from the price barcode, when already scanned. */
  cCode: string | null
  /** Series names the user already has, so the AI reuses their spelling. */
  existingSeries: string[]
}

export interface SeriesSuggestion {
  seriesName: string | null
  volumeNumber: string | null
}

const outputSchema = z.object({
  seriesName: z.string().nullable(),
  volumeNumber: z.string().nullable(),
})

const instructions = `あなたは日本の蔵書管理アプリで、書誌データから「シリーズ名」と「巻数」を決める係です。
渡された書誌データだけを根拠に判断し、JSON で答えてください。

ルール:
- 漫画（C コードの 2 桁目が 9、NDC が 726.1、またはコミックスのレーベルに属する本）は、作品名をシリーズ名にします。作品名は、タイトルから巻数・英語の並列タイトル（「 = 」以降）・レーベル名を除いたものです。巻数は算用数字だけで書きます（例: 「3」）。
- 新書・文庫・選書・コミックスなどのレーベル名（例: 「角川文庫」「岩波新書 新赤版」）は、シリーズ名にしません。レーベルは別に記録します。
- 漫画以外の本は、同じ作品が巻を重ねて続く場合（例: 「竜の道」の 1、2、3）だけ作品名をシリーズ名にし、単独の作品ならシリーズ名と巻数を null にします。レーベル内の通し番号や、「な-1-1」のような著者記号は巻数ではありません。
- 上下巻・前後編の本は、巻数を「上」「中」「下」「前」「後」のいずれかにします。
- 「既存のシリーズ名」に同じシリーズがあれば、その表記をそのまま使います。
- 資料に書かれていない作品名・レーベル名・番号は作りません。判断できない項目は null にします。`

function describe(input: SeriesInput) {
  const lines = [
    `タイトル: ${input.title}`,
    input.subtitle && `サブタイトル: ${input.subtitle}`,
    input.publisher && `出版社: ${input.publisher}`,
    input.authors.length > 0 &&
      `著者: ${input.authors.map((author) => author.name).join('、')}`,
    input.cCode && `C コード: ${input.cCode}`,
    ...input.seriesHints.map((hint) => `${hint.label}: ${hint.value}`),
    input.existingSeries.length > 0 &&
      `既存のシリーズ名: ${input.existingSeries.join(' / ')}`,
  ]
  return lines.filter(Boolean).join('\n')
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

/**
 * Ask Claude for the series and volume. Returns null when no API key is
 * configured or the call fails, so registration never depends on it.
 */
export async function suggestSeries(
  input: SeriesInput,
  env: SeriesBindings,
): Promise<SeriesSuggestion | null> {
  if (!env.ANTHROPIC_API_KEY) return null
  try {
    const client = new Anthropic({
      apiKey: env.ANTHROPIC_API_KEY,
      maxRetries: 1,
      timeout: 10_000,
    })
    const response = await client.messages.parse({
      model: 'claude-haiku-5-5',
      max_tokens: 1024,
      system: instructions,
      messages: [{ role: 'user', content: describe(input) }],
      output_config: {
        effort: 'low',
        format: zodOutputFormat(outputSchema),
      },
    })
    if (response.stop_reason !== 'end_turn' || !response.parsed_output)
      return null
    const grounded = groundSuggestion(input, response.parsed_output)
    return grounded.seriesName || grounded.volumeNumber ? grounded : null
  } catch {
    return null
  }
}
