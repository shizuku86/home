import { describe, expect, it } from 'vitest'

import {
  normalizeContributor,
  normalizeContributors,
} from './book-contributors'

describe('normalizeContributor', () => {
  it.each([
    // openBD / NDL catalog forms observed for real ISBNs.
    ['夏目, 漱石, 1867-1916', null, '夏目漱石', null],
    ['夏目,漱石,1867-1916', null, '夏目漱石', null],
    ['松浦, 法子', null, '松浦法子', null],
    ['仙塲, 大也', '著者', '仙塲大也', '著者'],
    ['Smith, John', null, 'John Smith', null],
    ['村上 春樹 (1949-)', null, '村上 春樹', null],
    ['山田　太郎', null, '山田 太郎', null],
    ['  ,山田太郎、 ', null, '山田太郎', null],
    ['山田太郎／訳', null, '山田太郎', '訳者'],
    ['山田太郎 著', null, '山田太郎', '著者'],
    ['山田太郎/イラスト', '著者', '山田太郎', '著者'],
    ['山田太郎／キャラクター原案', null, '山田太郎', 'キャラクター原案'],
    ['山田太郎／脚本', null, '山田太郎', '脚本'],
    // A slash between family and given names becomes a half-width space.
    ['田中／卓志', '著者', '田中 卓志', '著者'],
    ['鯨井/あめ', null, '鯨井 あめ', null],
    ['田中／卓志／訳', null, '田中 卓志', '訳者'],
    ['AC/DC', null, 'AC/DC', null],
    // A one-character given name that is also a role word stays a name
    // when the catalog gives the role apart.
    ['山田／文', '著者', '山田 文', '著者'],
    ['佐藤/作', '著者', '佐藤 作', '著者'],
    ['山田太郎／訳', '訳者', '山田太郎', '訳者'],
    ['山田／文', null, '山田 文', null],
    ['山田太郎／作', null, '山田太郎', '著者'],
    ['李／訳', '訳者', '李', '訳者'],
    ['呉／編', null, '呉', '編者'],
  ])('%s → %s', (name, role, expectedName, expectedRole) => {
    expect(normalizeContributor(name, role)).toEqual({
      name: expectedName,
      role: expectedRole,
    })
  })

  it('keeps names that merely end with a role character', () => {
    expect(normalizeContributor('鈴木作')).toEqual({
      name: '鈴木作',
      role: null,
    })
  })

  it('gives the same name when normalized again', () => {
    for (const [name, role] of [
      ['山田／文', null],
      ['山田／文', '著者'],
      ['田中／卓志', null],
      ['李／訳', '訳者'],
    ] as const) {
      const once = normalizeContributor(name, role)
      expect(once).not.toBeNull()
      expect(normalizeContributor(once!.name, once!.role)).toEqual(once)
    }
  })

  it('drops empty names', () => {
    expect(normalizeContributor(' , 、 ')).toBeNull()
  })
})

describe('normalizeContributors', () => {
  it('splits nothing, dedupes, and drops blanks', () => {
    expect(
      normalizeContributors([
        { name: '夏目, 漱石', role: '著者' },
        { name: '夏目漱石', role: '著者' },
        { name: ' ' },
        { name: '鈴木一郎', role: '訳者' },
      ]),
    ).toEqual([
      { name: '夏目漱石', role: '著者' },
      { name: '鈴木一郎', role: '訳者' },
    ])
  })
})
