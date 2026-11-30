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
  return product
    ? `https://www.amazon.co.jp/dp/${product[1].toUpperCase()}/`
    : value
}
