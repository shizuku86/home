// Reads the page text from `text/<language>/<area>.lang` and writes one
// TypeScript module per area to `src/text/<area>.gen.ts`, which the pages
// import (docs/text.md). Not committed: written after `pnpm install`, and
// again by the build, the dev server, typecheck, lint and the tests.

import {
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'

/** The language every key is written in first; the others may leave keys out. */
export const baseLanguage = 'ja'

const keyPattern = /^[A-Za-z][A-Za-z0-9._-]*$/
const areaPattern = /^[a-z][a-z0-9-]*$/
const placeholderPattern = /\{([A-Za-z][A-Za-z0-9]*)\}/g

export class TextFileError extends Error {}

type Table = Record<string, string>

/** One `.lang` file: `key = text` lines; `#` begins a comment line. */
export function parseLang(source: string, file: string) {
  const table: Record<string, string> = {}
  source
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .forEach((raw, index) => {
      const line = raw.trim()
      if (!line || line.startsWith('#')) return
      const at = `${file}:${index + 1}`
      const equals = line.indexOf('=')
      if (equals < 0)
        throw new TextFileError(`${at}: 「キー = 文言」の形ではありません`)
      const key = line.slice(0, equals).trim()
      if (!keyPattern.test(key))
        throw new TextFileError(
          `${at}: キー「${key}」は英字で始め、英数字と . _ - で書いてください`,
        )
      if (key in table)
        throw new TextFileError(`${at}: キー「${key}」が2回あります`)
      const text = line
        .slice(equals + 1)
        .trim()
        .replace(/\\(n|\\)/g, (_, c: string) => (c === 'n' ? '\n' : '\\'))
      // Braces only around a name: `{user-name}` or a lone `{` would show.
      if (/[{}]/.test(text.replace(placeholderPattern, '')))
        throw new TextFileError(
          `${at}: { } は {名前} の形（英字で始め、英数字だけ）でだけ使えます`,
        )
      table[key] = text
    })
  return table
}

/** The names put into a text, as `{name}`. */
export const placeholdersOf = (text: string) =>
  [...new Set([...text.matchAll(placeholderPattern)].map((m) => m[1]))].sort()

/** Every area's text in every language, checked against the base language. */
export function readTexts(textDir: string) {
  const languages = readdirSync(textDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort((a, b) =>
      a === baseLanguage ? -1 : b === baseLanguage ? 1 : a < b ? -1 : 1,
    )
  if (languages[0] !== baseLanguage)
    throw new TextFileError(
      `${textDir}: ${baseLanguage} のフォルダがありません`,
    )
  const areas: Record<string, Record<string, Record<string, string>>> = {}
  for (const language of languages)
    for (const name of readdirSync(join(textDir, language)).sort()) {
      if (!name.endsWith('.lang')) continue
      const area = name.slice(0, -'.lang'.length)
      const file = join(textDir, language, name)
      if (!areaPattern.test(area))
        throw new TextFileError(
          `${file}: ファイル名は英小文字・数字・- で書いてください`,
        )
      const table = parseLang(readFileSync(file, 'utf8'), file)
      const read: Partial<Record<string, Partial<Record<string, Table>>>> =
        areas
      const base = read[area]?.[baseLanguage]
      if (language !== baseLanguage) {
        if (!base)
          throw new TextFileError(
            `${file}: ${baseLanguage}/${name} がありません`,
          )
        for (const [key, text] of Object.entries(table)) {
          if (!(key in base))
            throw new TextFileError(
              `${file}: キー「${key}」は ${baseLanguage}/${name} にありません`,
            )
          if (placeholdersOf(text).join() !== placeholdersOf(base[key]).join())
            throw new TextFileError(
              `${file}: 「${key}」の {…} が ${baseLanguage}/${name} と違います`,
            )
        }
      }
      ;(areas[area] ??= {})[language] = table
    }
  return areas
}

/** The module written for one area. */
export function moduleOf(
  area: string,
  languages: Record<string, Record<string, string>>,
) {
  const lines = [
    `// 自動で作ったファイルです。直すときは text/<言語>/${area}.lang を直してください。`,
    '',
    'export default {',
  ]
  for (const [language, table] of Object.entries(languages)) {
    lines.push(`  ${JSON.stringify(language)}: {`)
    for (const [key, text] of Object.entries(table))
      lines.push(`    ${JSON.stringify(key)}: ${JSON.stringify(text)},`)
    lines.push('  },')
  }
  lines.push('} as const', '')
  return lines.join('\n')
}

/** Writes every area's module; removes those whose files are gone. */
export function generateTexts(webDir: string) {
  const areas = readTexts(join(webDir, 'text'))
  const outDir = join(webDir, 'src', 'text')
  mkdirSync(outDir, { recursive: true })
  const written = new Set<string>()
  for (const [area, languages] of Object.entries(areas)) {
    const name = `${area}.gen.ts`
    written.add(name)
    const path = join(outDir, name)
    const content = moduleOf(area, languages)
    let current = ''
    try {
      current = readFileSync(path, 'utf8')
    } catch {
      // Not written yet.
    }
    if (current !== content) writeFileSync(path, content)
  }
  for (const name of readdirSync(outDir))
    if (name.endsWith('.gen.ts') && !written.has(name))
      rmSync(join(outDir, name))
}

if (import.meta.main) generateTexts(join(import.meta.dirname, '..'))
