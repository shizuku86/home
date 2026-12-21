import { readFileSync, readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

// The pages' words are written in text/<language>/web/*.lang, never in the
// code (docs/text.md). This finds Japanese left in the code, outside
// comments, so a new screen cannot slip its words in.

const srcDir = join(import.meta.dirname, '..', '..')
const japanese = /[\u3040-\u30ff\u3400-\u9fff]/

/**
 * Japanese that stays in the code on purpose: each language's own name,
 * and the words matched against what is typed or looked up (docs/text.md).
 */
const allowed: Record<string, RegExp> = {
  'lib/text/language-names.ts': /'日本語'/,
  // The role a book's data gives its writers, as the catalog spells it.
  'components/author-input.tsx': /'著者'/,
  // Readings typed to find a block, as well as its English names.
  'components/markdown-editor/block-commands.tsx': /keywords: \[/,
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory())
      return entry.name === 'text' ? [] : sourceFiles(path)
    return /\.tsx?$/.test(entry.name) &&
      !/\.test\.tsx?$|\.gen\.ts$/.test(entry.name)
      ? [path]
      : []
  })
}

/** The code without its comments (strings holding `//` are rare enough). */
const withoutComments = (source: string) =>
  source
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1')

describe('the pages’ words', () => {
  it('are not written in the code', () => {
    const found: string[] = []
    for (const file of sourceFiles(srcDir)) {
      const name = relative(srcDir, file).split('\\').join('/')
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
