import {
  dropParallelTitle,
  dropTrailingSeparator,
  normalizeBookText,
  normalizeLabelNumber,
} from '../../shared/book-metadata'

import type { SeriesHint } from './book-lookup'
import { kanjiNumber } from './book-series-ai'
import type { SeriesSuggestion } from './book-series-ai'

/**
 * Free, rule-based series inference from openBD and NDL Search clues.
 * Claude is only asked when these rules cannot name a series.
 */
export interface SeriesRuleInput {
  title: string
  seriesHints: SeriesHint[]
  /** Four-digit C-code; its second digit 9 means comics. */
  cCode: string | null
}

const volumePrefix = /^(?:vol(?:ume)?|no)\.?\s*|^#\s*/i

const namedVolumes = new Set(['上', '中', '下', '前', '後'])
const comicLabel = /コミック|ｺﾐｯｸ|comics?\b|マンガ|まんが|漫画/i

function hintValues(hints: SeriesHint[], label: string) {
  return hints.filter((hint) => hint.label === label).map((hint) => hint.value)
}

/** `上`, `上巻`, `前編`, `(下)` and similar part markers. */
const namedPartPattern = String.raw`[(（]?\s*([上中下前後])\s*(?:巻|編)?\s*[)）]?`

/**
 * `1`, `１`, `第3巻`, `十二` → Arabic numerals; `上`, `上巻`, `(下)`, `前編` →
 * `上`/`下`/`前`/…; anything else → null.
 */
export function parseVolume(value: string | null | undefined) {
  const text = normalizeBookText(value)
    ?.normalize('NFKC')
    // `VOL.3`, `Vol 3`, `volume3`, `No.3`, `#3` mark a volume number too.
    .replace(volumePrefix, '')
  if (!text) return null
  const part = new RegExp(`^${namedPartPattern}$`).exec(text)?.[1]
  if (part && namedVolumes.has(part)) return part
  const match = text.match(
    // `NARUTO 巻ノ1` / `巻ノ一` / `巻之一` number volumes after 巻.
    /^(?:第\s*|巻\s*[ノ之]\s*)?(\d+|[〇一二三四五六七八九十百千]+)\s*(?:巻)?$/,
  )
  if (!match) return null
  const number = /^\d+$/.test(match[1])
    ? Number(match[1])
    : kanjiNumber(match[1])
  return number > 0 ? String(number) : null
}

/**
 * Full-width ASCII (`１`, `ＶＯＬ`, `＝`) and the ideographic space to their
 * half-width forms. Unlike NFKC this keeps `Ⅲ` and `㍿`, which are part of
 * a work's name and must stay as written in the series name.
 */
function foldWidth(value: string) {
  return (
    value
      .replace(/[！-～]/g, (char) =>
        String.fromCharCode(char.charCodeAt(0) - 0xfee0),
      )
      // `\s` also matches the ideographic space.
      .replace(/\s/g, ' ')
  )
}

/**
 * `ミハルの戦場 = MIHARU'S SEAT OF WAR. 1` → `{ work: 'ミハルの戦場', volume: '1' }`.
 * The parallel title after ` = ` is dropped, then a trailing volume is split off
 * when a space or `第…巻` separates it from the work title.
 */
export function splitVolumeFromTitle(title: string) {
  // Catalogs write ` = `; an unspaced or full-width `＝` goes through the
  // shared check, which keeps formulas such as `エネルギー=mc2`.
  const text = /\s=\s/.test(title) ? title : dropParallelTitle(title)
  const parallel = foldWidth(text).split(/\s+=\s+/)
  const main = parallel[0].trim()
  const lastPart = parallel.at(-1)?.trim() ?? ''
  const trailing =
    // `作品名 VOL.3`, `作品名Vol. 3`, `作品名 volume 3`, `作品名 #3`.
    // `#` only after a space, so `C# 7` keeps its name.
    /^(.+?)[\s.,:・-]*((?:\b(?:vol(?:ume)?|no)\.?|(?<=\s)#)\s*\d+)$/i.exec(
      main,
    ) ??
    /^(.+?)\s*(第\s*(?:\d+|[〇一二三四五六七八九十百千]+)\s*巻)$/.exec(main) ??
    /^(.+?)\s*(巻\s*[ノ之]\s*(?:\d+|[〇一二三四五六七八九十百千]+))$/.exec(
      main,
    ) ??
    // `細雪上巻`, `作品名 前編`, `細雪(上)`: a 巻/編 suffix or brackets make the
    // part marker unambiguous even without a space.
    /^(.+?)\s*([(（]\s*[上中下前後]\s*(?:巻|編)?\s*[)）]|[上中下]巻|[前後]編)$/.exec(
      main,
    ) ??
    /^(.+?)\s+(\d+|[〇一二三四五六七八九十百千]+|[上中下])$/.exec(main)
  if (trailing) {
    return {
      // `WIND BREAKER. 2`: the period only separates the volume.
      work: normalizeBookText(dropTrailingSeparator(trailing[1].trim())),
      volume: parseVolume(trailing[2]),
    }
  }
  // The volume may only appear at the end of the parallel title (`… WAR. 1`).
  const parallelVolume =
    parallel.length > 1 ? /[\s.](\d+)$/.exec(lastPart)?.[1] : undefined
  return {
    work: normalizeBookText(main),
    volume: parseVolume(parallelVolume),
  }
}

/**
 * `岩波新書 新赤版 ; 1984` → name, serial `1984`, and number `1984`;
 * `新潮文庫 ; な-1-1` → no serial (it is no volume) but number `な-1-1`.
 */
function splitLabel(value: string) {
  const [name, ...rest] = value.split(/\s*;\s*/)
  const serial = rest.map(parseVolume).find(Boolean) ?? null
  const number = rest.map(normalizeLabelNumber).find(Boolean) ?? null
  return { name: normalizeBookText(name), serial, number }
}

function isComic(
  input: Pick<SeriesRuleInput, 'cCode' | 'seriesHints'>,
  labels: string[],
) {
  if (input.cCode?.[1] === '9') return true
  const ndc = hintValues(input.seriesHints, '国会図書館の分類(NDC)')
  if (ndc.some((code) => code.startsWith('726.1'))) return true
  return labels.some((label) => comicLabel.test(label))
}

/**
 * The catalog's label, such as `角川文庫` or `ジャンプコミックス`, without
 * its serial number. It is kept apart from the series, which only groups the
 * volumes of one work.
 */
export function inferLabel(input: Pick<SeriesRuleInput, 'seriesHints'>) {
  const labels = [
    ...hintValues(input.seriesHints, '国会図書館のシリーズ・レーベル'),
    ...hintValues(input.seriesHints, 'openBDのシリーズ・レーベル'),
  ]
  return labels.map(splitLabel).find((value) => value.name)?.name ?? null
}

/**
 * The book's number within its label (`す-12-01`, `KCA437-1`, `15706`).
 * openBD's collection number comes first, then NDL's `レーベル ; 番号`. For
 * other books with a label, a numeric NDL volume is the label's serial
 * (`岩波新書` 1984). A comic's bare number is its volume, not a label number.
 */
export function inferLabelNumber(
  input: Pick<SeriesRuleInput, 'cCode' | 'seriesHints'>,
) {
  const hints = input.seriesHints
  const labels = [
    ...hintValues(hints, '国会図書館のシリーズ・レーベル'),
    ...hintValues(hints, 'openBDのシリーズ・レーベル'),
  ]
  const comic = isComic(input, labels)
  const ndlVolumes =
    labels.length > 0 && !comic
      ? hintValues(hints, '国会図書館の巻').filter((value) =>
          /^\d+$/.test(parseVolume(value) ?? ''),
        )
      : []
  return (
    [
      ...hintValues(hints, 'openBDのレーベル番号'),
      ...labels.map((label) => splitLabel(label).number),
      ...ndlVolumes,
    ]
      .map(normalizeLabelNumber)
      .find((value) => value && !(comic && parseVolume(value))) ?? null
  )
}

export function inferSeriesFromCatalog(
  input: SeriesRuleInput,
): SeriesSuggestion | null {
  const hints = input.seriesHints
  const ndlTitle = hintValues(hints, '国会図書館のタイトル原文')[0]
  const ndlVolume = hintValues(hints, '国会図書館の巻')
    .map(parseVolume)
    .find(Boolean)
  const labels = [
    ...hintValues(hints, '国会図書館のシリーズ・レーベル'),
    ...hintValues(hints, 'openBDのシリーズ・レーベル'),
  ]
  const fromTitle = splitVolumeFromTitle(
    hintValues(hints, 'openBDのタイトル原文')[0] ?? input.title,
  )

  const work = ndlTitle ? splitVolumeFromTitle(ndlTitle).work : fromTitle.work

  // Comics: the work title is the series. A comic's work title is enough even
  // without a volume; Claude could not ground a volume the data lacks anyway.
  if (isComic(input, labels)) {
    if (!work) return null
    return { seriesName: work, volumeNumber: ndlVolume ?? fromTitle.volume }
  }

  // Other books with a label (shinsho, bunko, …): the label is kept apart
  // (`inferLabel`), and a numeric NDL volume is the label's serial number
  // (`岩波新書 新赤版` 1984), not a volume. Only 上/中/下/前/後 mark parts of
  // one work, which then becomes the series.
  const label = labels.map(splitLabel).find((value) => value.name)
  const openBdVolume = hintValues(hints, 'openBDの巻・番号')
    .map(parseVolume)
    .find(Boolean)
  // Any source may be the only one that knows it is part 上/下 of a work.
  const namedPart = [ndlVolume, openBdVolume, fromTitle.volume].find(
    (volume) => volume && namedVolumes.has(volume),
  )
  if (namedPart && work) return { seriesName: work, volumeNumber: namedPart }

  // Whether a labelled book continues a work (竜の道 in 幻冬舎文庫) is left
  // to Claude, which knows the label is not the series.
  if (label?.name) return null

  // Numbered works without a label.
  if (ndlVolume && work) return { seriesName: work, volumeNumber: ndlVolume }
  return null
}
