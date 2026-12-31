// The YouTube videos a routine step plays. Only the video's ID is kept;
// the player is YouTube's privacy-enhanced one (youtube-nocookie.com),
// the only frame the page's policy lets in.

const videoIdPattern = /^[A-Za-z0-9_-]{11}$/
const hosts = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
])

/** A video's ID, if it is one. */
export const videoIdOf = (value: unknown) =>
  typeof value === 'string' && videoIdPattern.test(value) ? value : undefined

/**
 * The video a YouTube link (or a bare ID) names: `youtu.be/ID`,
 * `youtube.com/watch?v=ID`, `/shorts/ID`, `/embed/ID`, `/live/ID`.
 */
export function videoIdOfUrl(text: string): string | undefined {
  const given = text.trim()
  const bare = videoIdOf(given)
  if (bare) return bare
  let url: URL
  try {
    url = new URL(given)
  } catch {
    return undefined
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return undefined
  if (url.hostname === 'youtu.be') return videoIdOf(url.pathname.split('/')[1])
  if (!hosts.has(url.hostname)) return undefined
  if (url.pathname === '/watch') return videoIdOf(url.searchParams.get('v'))
  const [, section, id] = url.pathname.split('/') as (string | undefined)[]
  return section && ['shorts', 'embed', 'live'].includes(section)
    ? videoIdOf(id)
    : undefined
}

/** The player of a video, to show in a frame. */
export const embedUrl = (videoId: string, autoplay = true) =>
  `https://www.youtube-nocookie.com/embed/${videoId}?${autoplay ? 'autoplay=1&' : ''}rel=0&playsinline=1`

/** The video's page on YouTube. */
export const watchUrl = (videoId: string) => `https://youtu.be/${videoId}`
