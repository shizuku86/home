/**
 * Normalization shared by book lookup, registration, and editing.
 *
 * Provider data (openBD, NDL Search, Google Books) arrives in library-catalog
 * formats such as `夏目, 漱石, 1867-1916`, `200306`, or `Title : Subtitle`.
 * These helpers turn it into the display form stored in D1.
 */

export interface Contributor {
  name: string
  role: string | null
}

/** Roles offered in the UI. `null` means the role is unknown. */
export const contributorRoles = [
  '著者',
  '編者',
  '訳者',
  '監修',
  'イラスト',
  '原作',
  'キャラクター原案',
  '脚本',
  '漫画',
  '写真',
] as const

const onixRoles: Record<string, string> = {
  A01: '著者',
  A12: 'イラスト',
  A13: '写真',
  B01: '編者',
  B06: '訳者',
}

const roleWords: Record<string, string> = {
  著: '著者',
  著者: '著者',
  作: '著者',
  文: '著者',
  編: '編者',
  編者: '編者',
  編集: '編者',
  編著: '編者',
  訳: '訳者',
  訳者: '訳者',
  翻訳: '訳者',
  監修: '監修',
  絵: 'イラスト',
  画: 'イラスト',
  イラスト: 'イラスト',
  原作: '原作',
  キャラクター原案: 'キャラクター原案',
  脚本: '脚本',
  漫画: '漫画',
  マンガ: '漫画',
  写真: '写真',
}

// Titles may legitimately start or end with `/`, `・`, or `:` (`/dev/null入門`),
// so general text only loses list separators. Names also lose role separators.
const textEdges = /^[\s,、，;；]+|[\s,、，;；]+$/g
const nameEdges = /^[\s,、，;；/／・:：]+|[\s,、，;；/／・:：]+$/g
const cjk = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー々〆]/u

function normalizeWith(value: string | null | undefined, edges: RegExp) {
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

export function onixContributorRole(code: string | null | undefined) {
  return code ? (onixRoles[code] ?? null) : null
}

/**
 * Convert catalog-style names (`夏目, 漱石, 1867-1916`, `Smith, John`) to display
 * names (`夏目漱石`, `John Smith`) and split a trailing role (`山田太郎／訳`).
 */
export function normalizeContributor(
  name: string,
  role: string | null = null,
): Contributor | null {
  let text = normalizeWith(name, nameEdges)
  if (!text) return null
  let detectedRole = normalizeBookText(role)

  // Life dates appended by library catalogs: `, 1867-1916` / `(1950-)`.
  text = text
    .replace(/[,，]\s*\d{3,4}\s*-\s*(?:\d{3,4})?\s*$/, '')
    .replace(/[(（]\s*\d{3,4}\s*-\s*(?:\d{3,4})?\s*[)）]\s*$/, '')
    .trim()

  // Split a trailing role only when a slash or space separates it
  // (`山田太郎／訳`, `山田太郎 著`), so names ending in a role character stay intact.
  const suffix = text.match(/^(.+?)\s*(?:[/／]|\s)\s*([^\s/／]+)$/)
  const suffixRole = suffix ? roleWords[suffix[2]] : undefined
  // 文 and 作 are also common one-character given names: after a slash and a
  // short family name (`山田／文`), they are the name, not the role. Other
  // role words (`李／訳`, `呉／編`) stay roles.
  // A space counts too, so normalizing `山田 文` again keeps it.
  const nameSplit = /^\p{Script=Han}{1,3}(?:\s*[/／]\s*|\s+)[文作]$/u.test(text)
  if (suffix && suffixRole && !nameSplit) {
    text = suffix[1].trim()
    detectedRole ??= suffixRole
  }

  // Catalogs sometimes split a Japanese name with a slash (`田中／卓志`):
  // family and given names are kept apart by a half-width space instead.
  const slashed = text.match(/^([^\s/／]+)\s*[/／]\s*([^\s/／]+)$/)
  if (slashed && cjk.test(slashed[1]) && cjk.test(slashed[2])) {
    text = `${slashed[1]} ${slashed[2]}`
  }

  const inverted = text.match(/^([^,，]+)[,，]\s*([^,，]+)$/)
  if (inverted) {
    const family = inverted[1].trim()
    const given = inverted[2].trim()
    text =
      cjk.test(family) || cjk.test(given)
        ? `${family}${given}`
        : `${given} ${family}`
  }

  text = normalizeWith(text, nameEdges)
  if (!text) return null
  return { name: text, role: detectedRole }
}

export function normalizeContributors(
  contributors: { name: string; role?: string | null }[],
) {
  const seen = new Set<string>()
  const result: Contributor[] = []
  for (const contributor of contributors) {
    const normalized = normalizeContributor(
      contributor.name,
      contributor.role ?? null,
    )
    if (!normalized) continue
    const key = `${normalized.name}\u0000${normalized.role ?? ''}`
    if (seen.has(key)) continue
    seen.add(key)
    result.push(normalized)
  }
  return result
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

/** ISBN-10 equals the Amazon ASIN for printed books. Only 978 ISBNs have one. */
export function isbn13ToIsbn10(isbn13: string) {
  if (!/^978\d{10}$/.test(isbn13)) return null
  const body = isbn13.slice(3, 12)
  const sum = body
    .split('')
    .reduce((total, digit, index) => total + Number(digit) * (10 - index), 0)
  const check = (11 - (sum % 11)) % 11
  return `${body}${check === 10 ? 'X' : String(check)}`
}

/**
 * Amazon's cover for an ISBN, up to 500px tall: much sharper than the
 * 128px Google Books scans. A missing cover comes back as a 1×1 GIF.
 */
export function amazonCoverUrl(isbn13: string | null | undefined) {
  const isbn10 = isbn13 ? isbn13ToIsbn10(isbn13) : null
  return isbn10
    ? `https://images-na.ssl-images-amazon.com/images/P/${isbn10}.09.LZZZZZZZ.jpg`
    : null
}

const googleCoverPattern = /^https:\/\/books\.google\.[a-z.]+\/books\/content\?/

export function isGoogleCover(url: string) {
  return googleCoverPattern.test(url)
}

/**
 * A Google Books cover asked for at up to 800px wide (`fife`); the plain
 * URL gives a 128px thumbnail. Other URLs are returned as they are.
 */
export function largerGoogleCover(url: string) {
  if (!isGoogleCover(url) || /[?&]fife=/.test(url)) return url
  return `${url}&fife=w800`
}

export function amazonSearchUrl(isbn13: string) {
  return `https://www.amazon.co.jp/s?k=${encodeURIComponent(isbn13)}`
}

export function amazonProductUrlFromIsbn(isbn13: string) {
  const isbn10 = isbn13ToIsbn10(isbn13)
  return isbn10 ? `https://www.amazon.co.jp/dp/${isbn10}/` : null
}

/**
 * Whether a book's Amazon page is the one for its ISBN. A paper book's
 * page is `dp/<ISBN-10>`; a page numbered `B0…` is another product, most
 * often the Kindle edition or a set. Decided from the link alone: nothing
 * is fetched from Amazon.
 */
export type AmazonLinkState = 'isbn' | 'other' | 'none'

export function amazonLinkState(
  isbn13: string | null | undefined,
  productUrl: string | null | undefined,
): AmazonLinkState {
  if (!productUrl) return 'none'
  const isbnPage = isbn13 ? amazonProductUrlFromIsbn(isbn13) : null
  return isbnPage && productUrl === isbnPage ? 'isbn' : 'other'
}
