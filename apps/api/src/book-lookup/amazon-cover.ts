import { amazonCoverUrl } from '../../../shared/book-metadata'
import { fetchCatalog } from './fetch-catalog'

/**
 * Amazon's cover for the ISBN when it has one. A missing cover is a 1×1 GIF
 * rather than an error, so only a real JPEG counts.
 */
export async function amazonCover(isbn13: string) {
  const url = amazonCoverUrl(isbn13)
  if (!url) return null
  try {
    const response = await fetchCatalog(url)
    if (!response.headers.get('content-type')?.includes('jpeg')) return null
    return (await response.arrayBuffer()).byteLength > 1000 ? url : null
  } catch {
    return null
  }
}
