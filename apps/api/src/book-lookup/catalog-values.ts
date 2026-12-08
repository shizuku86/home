import { normalizeBookText } from '../../../shared/book-text'
import {
  normalizeContributor,
  normalizeContributors,
  onixContributorRole,
} from '../../../shared/book-contributors'

type UnknownRecord = Record<string, unknown>

export function record(value: unknown): UnknownRecord {
  return value !== null && typeof value === 'object'
    ? (value as UnknownRecord)
    : {}
}

export function text(value: unknown): string | null {
  if (typeof value === 'string' && value.trim()) return value.trim()
  const content = record(value).content
  return typeof content === 'string' && content.trim() ? content.trim() : null
}

/** openBD (ONIX) uses a bare object where a single-element array is expected. */
export function array(value: unknown): unknown[] {
  if (Array.isArray(value)) return value
  return value !== null && typeof value === 'object' ? [value] : []
}

export function httpsUrl(value: string | null) {
  if (!value) return null
  const url = value.replace(/^http:\/\//, 'https://')
  return url.startsWith('https://') ? url : null
}

/**
 * Catalog entries without any role code are almost always the author.
 * A role written after the name (`山田太郎／訳`) still wins, and an unknown
 * ONIX code stays unknown instead of being guessed.
 */
export function catalogContributors(
  entries: { name: string; roleCode: string | null }[],
) {
  return normalizeContributors(
    entries.flatMap(({ name, roleCode }) => {
      const contributor = normalizeContributor(
        name,
        onixContributorRole(roleCode),
      )
      if (!contributor) return []
      return [
        {
          ...contributor,
          role: contributor.role ?? (roleCode ? null : '著者'),
        },
      ]
    }),
  )
}

export function hints(entries: [string, string | null | undefined][]) {
  const seen = new Set<string>()
  return entries.flatMap(([label, raw]) => {
    const value = normalizeBookText(raw)
    const key = `${label}\u0000${value}`
    if (!value || seen.has(key)) return []
    seen.add(key)
    return [{ label, value }]
  })
}
