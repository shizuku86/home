// Reads the text every app shows from `text/<language>/<app>/<area>.lang`
// and writes one TypeScript module per area into the app (`targets`),
// which its code imports (docs/text.md). Not committed: written after
// `pnpm install`, and again by the builds, the dev server, typecheck, lint
// and the tests. The Windows app reads the same files when it is built.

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

/**
 * Where each app's modules are written, from the repository's root; null
 * for the Windows app, whose build reads the files itself.
 */
export const targets: Record<string, string | null> = {
  web: 'apps/web/src/text',
  api: 'apps/api/src/text',
  admin: 'apps/admin/src/text',
  portfolio: 'apps/portfolio/src/text',
  shared: 'apps/shared/text',
  windows: null,
}

type Areas = Record<string, Record<string, Table>>

/** The language folders, the base one first. */
function languagesIn(textDir: string) {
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
  return languages
}

/**
 * Every app's areas in every language (`app → area → language → text`),
 * checked against the base language.
 */
export function readTexts(textDir: string) {
  const apps: Record<string, Areas> = {}
  for (const language of languagesIn(textDir))
    for (const app of readdirSync(join(textDir, language)).sort()) {
      const appDir = join(textDir, language, app)
      if (!(app in targets))
        throw new TextFileError(
          `${appDir}: アプリのフォルダは ${Object.keys(targets).join('・')} のどれかです`,
        )
      for (const name of readdirSync(appDir).sort()) {
        if (!name.endsWith('.lang')) continue
        const area = name.slice(0, -'.lang'.length)
        const file = join(appDir, name)
        if (!areaPattern.test(area))
          throw new TextFileError(
            `${file}: ファイル名は英小文字・数字・- で書いてください`,
          )
        const table = parseLang(readFileSync(file, 'utf8'), file)
        const read: Partial<Record<string, Partial<Areas>>> = apps
        const base = read[app]?.[area]?.[baseLanguage]
        if (language !== baseLanguage) {
          const baseFile = `${baseLanguage}/${app}/${name}`
          if (!base)
            throw new TextFileError(`${file}: ${baseFile} がありません`)
          for (const [key, text] of Object.entries(table)) {
            if (!(key in base))
              throw new TextFileError(
                `${file}: キー「${key}」は ${baseFile} にありません`,
              )
            if (
              placeholdersOf(text).join() !== placeholdersOf(base[key]).join()
            )
              throw new TextFileError(
                `${file}: 「${key}」の {…} が ${baseFile} と違います`,
              )
          }
        }
        ;((apps[app] ??= {})[area] ??= {})[language] = table
      }
    }
  return apps
}

/** The module written for one area. */
export function moduleOf(
  app: string,
  area: string,
  languages: Record<string, Table>,
) {
  const lines = [
    `// 自動で作ったファイルです。直すときは text/<言語>/${app}/${area}.lang を直してください。`,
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

/** The languages an app has text in, for choosing one. */
export const languagesModuleOf = (languages: string[]) =>
  [
    '// 自動で作ったファイルです。言語は text/<言語>/ のフォルダから決まります。',
    '',
    `export const languages = ${JSON.stringify(languages)} as const`,
    '',
  ].join('\n')

/** Writes `content` to `path` unless it holds it already. */
function writeIfChanged(path: string, content: string) {
  let current = ''
  try {
    current = readFileSync(path, 'utf8')
  } catch {
    // Not written yet.
  }
  if (current !== content) writeFileSync(path, content)
}

/**
 * Writes every app's modules from `text/` under `rootDir`, and the list of
 * its languages; removes the modules whose files are gone.
 */
export function generateTexts(rootDir: string) {
  const apps = readTexts(join(rootDir, 'text'))
  for (const [app, outPath] of Object.entries(targets)) {
    if (outPath === null) continue
    const outDir = join(rootDir, outPath)
    mkdirSync(outDir, { recursive: true })
    const areas = apps[app] ?? {}
    const written = new Set(['languages.gen.ts'])
    const languages = new Set<string>([baseLanguage])
    for (const [area, tables] of Object.entries(areas)) {
      Object.keys(tables).forEach((language) => languages.add(language))
      written.add(`${area}.gen.ts`)
      writeIfChanged(
        join(outDir, `${area}.gen.ts`),
        moduleOf(app, area, tables),
      )
    }
    writeIfChanged(
      join(outDir, 'languages.gen.ts'),
      languagesModuleOf([...languages]),
    )
    for (const name of readdirSync(outDir))
      if (name.endsWith('.gen.ts') && !written.has(name))
        rmSync(join(outDir, name))
  }
}

if (import.meta.main) generateTexts(join(import.meta.dirname, '..'))
