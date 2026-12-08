// Google Books cover URLs.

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
