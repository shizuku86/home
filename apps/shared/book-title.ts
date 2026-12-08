import { cjk, normalizeTitleText } from './book-text'

// A catalog's title, split from its subtitle and parallel title, with the
// volume written one way.

/** openBD and NDL put the subtitle after ` : ` in the title. */
export function splitCatalogTitle(
  title: string,
  subtitle: string | null | undefined,
) {
  const normalizedTitle = normalizeTitleText(title) ?? ''
  const normalizedSubtitle = normalizeTitleText(subtitle)
  const clean = (value: string) =>
    normalizeVolumeMarker(dropVolumeSeparator(dropParallelTitle(value)))
  if (normalizedSubtitle) {
    return moveSubtitleVolume(
      clean(normalizedTitle),
      dropParallelTitle(normalizedSubtitle),
    )
  }
  // Catalogs write `Title = Parallel title : Subtitle`, so split the subtitle
  // first and drop the parallel title from each part.
  const index = normalizedTitle.indexOf(' : ')
  if (index <= 0) return { title: clean(normalizedTitle), subtitle: null }
  const main =
    normalizeTitleText(normalizedTitle.slice(0, index)) ?? normalizedTitle
  const rest = normalizeTitleText(normalizedTitle.slice(index + 3))
  return moveSubtitleVolume(clean(main), rest && dropParallelTitle(rest))
}

// Matched on the original text (full-width digits included) so that no
// character outside the volume suffix is rewritten. `#` counts only after a
// space, keeping `C# 7` and `F#` intact.
const digits = '[0-9０-９]+'
const marker = String.raw`(?:\b(?:vol(?:ume)?|no)\.?|(?<=\s)[#＃])`
const toNumber = (value: string) => Number(value.normalize('NFKC'))

/** `副題 1`, `副題 第2巻`, `副題 VOL.3`, `副題 #4` end with a volume number. */
const trailingVolume = new RegExp(
  String.raw`^(.*?\S)\s*(?:${marker}\s*|\s+第\s*|\s+)(${digits})\s*巻?$`,
  'i',
)

/**
 * The volume is kept after the title, not the subtitle: `作品名` + `副題 1`
 * becomes `作品名 1` + `副題`. Left alone when the title already has a volume.
 */
function moveSubtitleVolume(title: string, subtitle: string | null) {
  if (!subtitle) return { title, subtitle: null }
  const match = trailingVolume.exec(subtitle)
  if (!match || hasTrailingVolume(title)) return { title, subtitle }
  return {
    title: `${title} ${toNumber(match[2])}`,
    subtitle: normalizeTitleText(match[1]),
  }
}

const markedVolume = new RegExp(
  String.raw`^(.*?\S)\s*${marker}\s*(${digits})$`,
  'i',
)

/** `葬送のフリーレン VOL.2` → `葬送のフリーレン 2`; `作品名 02` → `作品名 2`. */
export function normalizeVolumeMarker(title: string) {
  const match =
    markedVolume.exec(title) ?? /^(.*\S)\s+([0０][0-9０-９]+)$/.exec(title)
  return match ? `${match[1]} ${toNumber(match[2])}` : title
}

/**
 * Drop the parallel (usually English) title catalogs add after ` = `:
 * `ルリドラゴン = RURIDRAGON 1` → `ルリドラゴン 1`. The volume number sometimes
 * appears only in the parallel title, so it moves to the main title.
 *
 * Only a Japanese main title followed by a parallel title without Japanese
 * characters is treated this way, so titles such as `E = mc²` stay intact.
 */
export function dropParallelTitle(title: string) {
  // Catalogs write ` = `. Other sources use `＝` or no spaces, which formulas
  // (`エネルギー=mc2`) also do, so those need a parallel title made of words
  // that starts with a capital letter, optionally followed by a volume.
  const catalog = /\s=\s/.test(title)
  const [main, ...rest] = title.split(catalog ? /\s+=\s+/ : /\s*[=＝]\s*/)
  if (rest.length === 0) return title
  const parallel = rest.join(' = ')
  const base = main.trim()
  // A parallel title is written in words (`RURIDRAGON 1`); formulas and
  // values (`方程式 = 0`, `解 = x + 1`, `温度 = 20 °C`) belong to the title.
  // Without the catalog spacing, the Japanese title must also end in a
  // Japanese character: `機動戦士ガンダムSEED=DESTINY` is one title.
  const looksParallel = catalog
    ? /[A-Za-z]{2,}/.test(parallel) && !/[+*/^<>=]/.test(parallel)
    : cjk.test(base.at(-1) ?? '') &&
      /^[A-Z][A-Za-z'’.,!?&:-]*[A-Za-z](?:\s+[A-Za-z][A-Za-z'’.,!?&:-]*)*(?:\.?\s+[0-9０-９]+)?$/.test(
        parallel.trim(),
      )
  if (!cjk.test(base) || cjk.test(parallel) || !looksParallel) return title
  const volume = /(?:^|[\s.])(\d+)\s*$/.exec(parallel.normalize('NFKC'))?.[1]
  return volume && !hasTrailingVolume(base) ? `${base} ${volume}` : base
}

/** `作品名 3`, `作品名 第3巻`, `作品名3巻`, `細雪 上`, `作品名 (下)` already end in a volume. */
function hasTrailingVolume(title: string) {
  // A bare number counts only after a space: `ウルトラマン80` is a work title.
  // `NARUTO 巻ノ1` / `巻ノ一` also end in a volume.
  return /(?:\s\d+|巻|巻\s*[ノ之]\s*[\d〇一二三四五六七八九十百千]+|(?:vol(?:ume)?|no)\.?\s*\d+|[\s(（][上中下前後]編?[)）]?)\s*$/i.test(
    title.normalize('NFKC'),
  )
}

/**
 * Catalogs separate a volume with `. `: `WIND BREAKER. 2`, `雷雷雷. 1`. Drop that
 * period when it is the only one in the work title, so titles that use periods
 * themselves (`Q.E.D. 5`) and the Japanese full stop (`のあ先輩はともだち。 2`)
 * stay intact.
 */
export function dropVolumeSeparator(title: string) {
  const match =
    /^(.*\S)[.．]\s+((?:巻\s*[ノ之]\s*)?(?:\d+|[〇一二三四五六七八九十百千]+)|[上中下])$/.exec(
      title,
    )
  if (!match || /[.．]/.test(match[1])) return title
  return `${match[1]} ${match[2]}`
}

/** `WIND BREAKER.` → `WIND BREAKER` when the trailing period is the only one. */
export function dropTrailingSeparator(work: string) {
  const match = /^(.*\S)[.．]$/.exec(work)
  return match && !/[.．]/.test(match[1]) ? match[1] : work
}
