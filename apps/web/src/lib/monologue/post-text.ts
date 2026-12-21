import { maxPostLength } from './monologue-types'

/**
 * A post's text, as written (its lines and spaces kept), or undefined
 * when it is not text or too long. Empty is allowed: a post of photos.
 */
export function postTextOf(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  return [...value].length <= maxPostLength ? value : undefined
}
