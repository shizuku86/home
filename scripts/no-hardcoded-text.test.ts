import { readFileSync, readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

// The words shown are written in text/<language>/<app>/*.lang, never in
// the code (docs/text.md). This finds Japanese left in the code, outside
// comments, so a new screen cannot slip its words in.

const rootDir = join(import.meta.dirname, '..')
const codeDirs = [
  'apps/web/src',
  'apps/api/src',
  'apps/admin/src',
  'apps/portfolio/src',
  'apps/shared',
  'apps/windows/app/src',
  'apps/windows/app/overlay',
  'apps/windows/night/src',
  'apps/windows/service/src',
]
const japanese = /[\u3040-\u30ff\u3400-\u9fff]/

/**
 * Japanese that stays in the code on purpose: each language's own name,
 * and the words matched against what is typed or looked up (docs/text.md).
 */
const allowed: Partial<Record<string, RegExp>> = {
  'apps/web/src/lib/text/language-names.ts': /'日本語'/,
  // Readings typed to find a block, as well as its English names.
  'apps/web/src/components/markdown-editor/block-commands.tsx': /keywords: \[/,
  // Patterns for the series and labels a catalog names.
  'apps/shared/book-classification.ts': /^\s*(const \w+ = )?\/.*\/[a-z]*,?$/,
  // Units as the user writes them, for an assistant to copy (not shown).
  'apps/api/src/inbox/food-fields.ts': /^\s*\.describe\('Such as g, ml, /,
  // The same, and the names of the meals.
  'apps/api/src/inbox/meal-fields.ts':
    /\.describe\('Such as g, |^\s*'Which meal it was \(/,
  // The table's own name, told to the assistant to search in.
  'apps/api/src/assistant/tools.ts': /^- A product or a shop's dish: /,
  // A message for the developer when the impossible happens.
  'apps/windows/night/src/night_file.rs': /\.expect\("/,
}

/**
 * Files that read Japanese book data, or write it in the form it is kept
 * in: the catalogs' words, volume and role spellings, magazine codes.
 * Translating them would stop them matching (docs/text.md).
 */
const bookData = [
  'apps/api/src/book-lookup/',
  'apps/shared/book-catalog.ts',
  'apps/shared/book-contributors.ts',
  'apps/shared/book-order.ts',
  'apps/shared/book-series.ts',
  'apps/shared/book-series-rules.ts',
  'apps/shared/book-text.ts',
  'apps/shared/book-title.ts',
  'apps/shared/magazine-code.ts',
]

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory())
      return entry.name === 'text' ? [] : sourceFiles(path)
    return /\.(tsx?|rs|js|html)$/.test(entry.name) &&
      !/\.test\.tsx?$|\.gen\.ts$/.test(entry.name)
      ? [path]
      : []
  })
}

/**
 * The code without its comments (strings holding `//` are rare enough),
 * and a Rust file without its tests, kept at its end.
 */
const withoutComments = (source: string) =>
  source
    .replace(/#\[cfg\(test\)\][\s\S]*$/, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1')

describe('the pages’ words', () => {
  it('are not written in the code', () => {
    const found: string[] = []
    for (const file of codeDirs.flatMap((dir) =>
      sourceFiles(join(rootDir, dir)),
    )) {
      const name = relative(rootDir, file).split('\\').join('/')
      if (bookData.some((data) => name.startsWith(data))) continue
      const lines = withoutComments(readFileSync(file, 'utf8')).split('\n')
      lines.forEach((line, at) => {
        if (!japanese.test(line)) return
        if (allowed[name]?.test(line)) return
        found.push(`${name}:${at + 1}: ${line.trim()}`)
      })
    }
    expect(found).toEqual([])
  })
})
