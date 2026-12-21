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

const webDir = join(import.meta.dirname, '..')

/** A text folder made for a test, from `{ 'ja/a.lang': '…' }`. */
function textDirOf(files: Record<string, string>) {
  const dir = mkdtempSync(join(tmpdir(), 'text-'))
  for (const [name, source] of Object.entries(files)) {
    mkdirSync(join(dir, name.split('/')[0]), { recursive: true })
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
    const base = { 'ja/a.lang': 'hi = {name}さん\nbye = さようなら' }
    expect(
      readTexts(textDirOf({ ...base, 'en/a.lang': 'hi = Hi {name}' })),
    ).toEqual({
      a: {
        ja: { hi: '{name}さん', bye: 'さようなら' },
        en: { hi: 'Hi {name}' },
      },
    })
    for (const other of <Record<string, string>[]>[
      { 'en/a.lang': 'hi = Hi' },
      { 'en/a.lang': 'hello = Hi {name}' },
      { 'en/b.lang': 'hi = Hi' },
    ])
      expect(() => readTexts(textDirOf({ ...base, ...other }))).toThrow(
        TextFileError,
      )
    expect(() => readTexts(textDirOf({ 'en/a.lang': 'hi = Hi' }))).toThrow(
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

  it('write a module per area, and remove one whose files are gone', () => {
    const web = textDirOf({ 'ja/a.lang': 'hi = こんにちは' })
    const text = join(web, 'text')
    mkdirSync(text)
    renameSync(join(web, 'ja'), join(text, 'ja'))
    mkdirSync(join(web, 'src', 'text'), { recursive: true })
    writeFileSync(join(web, 'src', 'text', 'gone.gen.ts'), '')
    generateTexts(web)
    expect(readdirSync(join(web, 'src', 'text'))).toEqual(['a.gen.ts'])
    expect(readFileSync(join(web, 'src', 'text', 'a.gen.ts'), 'utf8')).toBe(
      moduleOf('a', { ja: { hi: 'こんにちは' } }),
    )
  })

  it('of this app read without a mistake', () => {
    expect(Object.keys(readTexts(join(webDir, 'text')))).toContain('common')
  })
})
