import type { ListedBook } from '../library-cache'
import type { CoverState } from './options'

export function isAmazonCover(url: string) {
  try {
    const host = new URL(url).hostname
    return /(^|\.)(media-amazon\.com|ssl-images-amazon\.com)$/.test(host)
  } catch {
    return false
  }
}

export function coverState(
  book: Pick<ListedBook, 'coverImageUrl' | 'coverApproved'>,
): CoverState {
  const url = book.coverImageUrl
  if (!url) return 'none'
  return book.coverApproved || isAmazonCover(url) ? 'good' : 'check'
}
