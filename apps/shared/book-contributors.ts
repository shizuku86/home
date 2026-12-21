import { cjk, normalizeBookText, normalizeWith } from './book-text'

// Contributors to a book as catalogs list them, in the form kept and shown.

export interface Contributor {
  name: string
  role: string | null
}

/**
 * The common role, kept as data in this spelling in every language: a
 * book's authors are shown without it.
 */
export const authorRole = '著者'

/** Roles offered in the UI. `null` means the role is unknown. */
export const contributorRoles = [
  authorRole,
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

// Names lose role separators (`山田太郎／訳`) as well as list separators.
const nameEdges = /^[\s,、，;；/／・:：]+|[\s,、，;；/／・:：]+$/g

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
