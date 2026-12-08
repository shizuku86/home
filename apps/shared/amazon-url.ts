// Links to a book on Amazon, built from its ISBN or tidied from a pasted URL.
// Nothing is fetched from Amazon.

/** A product page in the one form kept: `https://www.amazon.co.jp/dp/<ASIN>/`. */
function amazonProductUrl(asin: string) {
  return `https://www.amazon.co.jp/dp/${asin}/`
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

export function amazonSearchUrl(isbn13: string) {
  return `https://www.amazon.co.jp/s?k=${encodeURIComponent(isbn13)}`
}

export function amazonProductUrlFromIsbn(isbn13: string) {
  const isbn10 = isbn13ToIsbn10(isbn13)
  return isbn10 ? amazonProductUrl(isbn10) : null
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

/** Keep unrecognized URLs unchanged so existing URL validation still applies. */
export function normalizeAmazonProductUrl(value: string): string {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return value
  }
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    (url.hostname !== 'amazon.co.jp' && !url.hostname.endsWith('.amazon.co.jp'))
  ) {
    return value
  }
  const product = url.pathname.match(
    /\/(?:dp|gp\/product|gp\/aw\/d|exec\/obidos\/ASIN)\/([A-Z0-9]{10})(?=\/|$)/i,
  )
  return product ? amazonProductUrl(product[1].toUpperCase()) : value
}
