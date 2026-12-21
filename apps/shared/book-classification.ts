import { sharedLanguage } from './shared-language'
import { textIn } from './text-of'
import booksText from './text/books.gen'

/** Reading status and genre, shared by the API and the web forms. */

const say = textIn(booksText, sharedLanguage)

export const readingStatuses = [
  'unread',
  'reading',
  'finished',
  'abandoned',
] as const
export type ReadingStatus = (typeof readingStatuses)[number]

/** Read when shown, in the language of that page (docs/text.md). */
export const readingStatusLabels: Record<ReadingStatus, string> = {
  get unread() {
    return say('reading-status.unread')
  },
  get reading() {
    return say('reading-status.reading')
  },
  get finished() {
    return say('reading-status.finished')
  },
  get abandoned() {
    return say('reading-status.abandoned')
  },
}

/** A book can be rated once the owner has started reading it. */
export function canRate(status: ReadingStatus) {
  return status !== 'unread'
}

/** Ratings run from 1.0 to 5.0 in steps of 0.1. */
export const minRating = 1
export const maxRating = 5

/** True for 1.0–5.0 with at most one decimal place. */
export function isValidRating(value: number) {
  const tenths = value * 10
  return (
    Number.isFinite(value) &&
    value >= minRating &&
    value <= maxRating &&
    Math.abs(tenths - Math.round(tenths)) < 1e-6
  )
}

export const bookGenres = [
  'manga',
  'novel',
  'light_novel',
  'nonfiction',
  'technical',
  'business',
  'practical',
  'study',
  'picture_book',
  'other',
] as const
export type BookGenre = (typeof bookGenres)[number]

export const bookGenreLabels: Record<BookGenre, string> = {
  get manga() {
    return say('genre.manga')
  },
  get novel() {
    return say('genre.novel')
  },
  get light_novel() {
    return say('genre.light-novel')
  },
  get nonfiction() {
    return say('genre.nonfiction')
  },
  get technical() {
    return say('genre.technical')
  },
  get business() {
    return say('genre.business')
  },
  get practical() {
    return say('genre.practical')
  },
  get study() {
    return say('genre.study')
  },
  get picture_book() {
    return say('genre.picture-book')
  },
  get other() {
    return say('genre.other')
  },
}

/** Catalog data that can tell a genre apart. */
export interface GenreClues {
  /** Four-digit C-code from the price barcode or openBD. */
  cCode: string | null
  /** NDC classification numbers such as `913.6` or `726.1`. */
  ndc: string[]
  /** Series or label names such as `電撃文庫` or `マンガワンコミックス`. */
  labels: string[]
}

const comicLabel = /コミック|ｺﾐｯｸ|comics?\b|マンガ|まんが|漫画/i

// Common light-novel labels; the C-code alone cannot tell them from novels.
const lightNovelLabel =
  /電撃文庫|スニーカー文庫|MF文庫|ファンタジア文庫|ガガガ文庫|GA文庫|ファミ通文庫|オーバーラップ文庫|HJ文庫|ダッシュエックス文庫|ラノベ文庫|一迅社文庫|富士見L文庫|角川ビーンズ文庫|コバルト文庫|ルルル文庫|講談社タイガ|メディアワークス文庫|ライトノベル/i

/**
 * Pick a genre from the C-code (target, form, content), NDC, and label.
 * Returns null when the clues do not decide; the user then chooses.
 *
 * C-code digits: 1st = target (2 practical, 4/6/7 study), 2nd = form
 * (7 picture book, 9 comics), 3rd–4th = content (79 comics, 93/97 novels,
 * 04 and 40–59 science and engineering, 33–34 economics and management).
 */
export function inferGenre(clues: GenreClues): BookGenre | null {
  const c = /^\d{4}$/.test(clues.cCode ?? '') ? clues.cCode! : null
  const target = c?.[0]
  const form = c?.[1]
  const content = c ? Number(c.slice(2)) : null
  const ndc = clues.ndc.map((code) => code.normalize('NFKC').trim())
  const ndcIs = (pattern: RegExp) => ndc.some((code) => pattern.test(code))

  if (
    form === '9' ||
    content === 79 ||
    ndcIs(/^726\.1/) ||
    clues.labels.some((label) => comicLabel.test(label))
  )
    return 'manga'
  if (form === '7' || ndcIs(/^726\.6/)) return 'picture_book'
  if (target === '4' || target === '6' || target === '7' || ndcIs(/^375/))
    return 'study'
  if (clues.labels.some((label) => lightNovelLabel.test(label)))
    return 'light_novel'
  // NDC 9x3 is fiction in each language (913 Japanese, 933 English, …).
  if (content === 93 || content === 97 || ndcIs(/^9\d3(\.|$)/)) return 'novel'
  if (
    (content !== null && (content === 4 || (content >= 40 && content <= 59))) ||
    ndcIs(/^(007|4\d\d|5[0-8]\d)/)
  )
    return 'technical'
  if (content === 33 || content === 34 || ndcIs(/^(33\d|67\d)/))
    return 'business'
  if (target === '2' || ndcIs(/^(59\d|7[0-9]\d)/)) return 'practical'
  if (c || ndc.length > 0) return 'nonfiction'
  return null
}
