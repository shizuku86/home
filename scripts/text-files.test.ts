import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { describe, expect, it } from 'vitest'

import {
  TextFileError,
  generateTexts,
  moduleOf,
  parseLang,
  readTexts,
} from './text-files'

const rootDir = join(import.meta.dirname, '..')

/** A text folder made for a test, from `{ 'ja/web/a.lang': '…' }`. */
function textDirOf(files: Record<string, string>) {
  const dir = mkdtempSync(join(tmpdir(), 'text-'))
  for (const [name, source] of Object.entries(files)) {
    mkdirSync(join(dir, ...name.split('/').slice(0, -1)), { recursive: true })
    writeFileSync(join(dir, name), source)
  }
  return dir
}

describe('the .lang files', () => {
  it('read key = text lines, skipping comments and blank lines', () => {
    expect(
      parseLang(
        '﻿# a comment\n\ntitle = ひとりごと\r\nlong =  一行目\\n二行目 \nsign = a = b\\\\n\n',
        'a.lang',
      ),
    ).toEqual({ title: 'ひとりごと', long: '一行目\n二行目', sign: 'a = b\\n' })
  })

  it('refuse a line without =, a bad key, or a key twice', () => {
    for (const source of ['title', '1st = x', 'a b = x', 'a = x\na = y'])
      expect(() => parseLang(source, 'a.lang')).toThrow(TextFileError)
    expect(() => parseLang('x\n', 'a.lang')).toThrow('a.lang:1')
  })

  it('check each other language against Japanese', () => {
    const base = { 'ja/web/a.lang': 'hi = {name}さん\nbye = さようなら' }
    expect(
      readTexts(textDirOf({ ...base, 'en/web/a.lang': 'hi = Hi {name}' })),
    ).toEqual({
      web: {
        a: {
          ja: { hi: '{name}さん', bye: 'さようなら' },
          en: { hi: 'Hi {name}' },
        },
      },
    })
    for (const other of <Record<string, string>[]>[
      { 'en/web/a.lang': 'hi = Hi' },
      { 'en/web/a.lang': 'hello = Hi {name}' },
      { 'en/web/b.lang': 'hi = Hi' },
      { 'en/api/a.lang': 'hi = Hi {name}' },
      { 'ja/phone/a.lang': 'hi = もしもし' },
    ])
      expect(() => readTexts(textDirOf({ ...base, ...other }))).toThrow(
        TextFileError,
      )
    expect(() => readTexts(textDirOf({ 'en/web/a.lang': 'hi = Hi' }))).toThrow(
      'ja のフォルダ',
    )
  })

  it('allow braces only around a name', () => {
    expect(parseLang('a = {name}さん{n2}', 'a.lang')).toEqual({
      a: '{name}さん{n2}',
    })
    for (const text of [
      '{user-name}',
      '{ name }',
      '{name',
      'name}',
      '{}',
      '{1}',
    ])
      expect(() => parseLang(`a = ${text}`, 'a.lang'), text).toThrow(
        TextFileError,
      )
  })

  it('write a module per area into its app, and the languages', () => {
    const root = mkdtempSync(join(tmpdir(), 'text-root-'))
    const text = textDirOf({
      'ja/web/a.lang': 'hi = こんにちは',
      'en/web/a.lang': 'hi = Hello',
      'ja/api/b.lang': 'no = いいえ',
    })
    renameSync(text, join(root, 'text'))
    const web = join(root, 'apps', 'web', 'src', 'text')
    mkdirSync(web, { recursive: true })
    writeFileSync(join(web, 'gone.gen.ts'), '')
    generateTexts(root)
    expect(readdirSync(web).sort()).toEqual(['a.gen.ts', 'languages.gen.ts'])
    expect(readFileSync(join(web, 'a.gen.ts'), 'utf8')).toBe(
      moduleOf('web', 'a', { ja: { hi: 'こんにちは' }, en: { hi: 'Hello' } }),
    )
    expect(readFileSync(join(web, 'languages.gen.ts'), 'utf8')).toContain(
      '["ja","en"]',
    )
    expect(
      readdirSync(join(root, 'apps', 'api', 'src', 'text')).sort(),
    ).toEqual(['b.gen.ts', 'languages.gen.ts'])
  })

  it('of this repository read without a mistake', () => {
    expect(Object.keys(readTexts(join(rootDir, 'text')).web)).toContain(
      'common',
    )
  })
})
