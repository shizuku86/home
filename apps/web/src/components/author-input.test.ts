import { describe, expect, it } from 'vitest'
import { authorRole } from '../../../shared/book-contributors'
import { formatAuthors, newAuthor } from './author-input'

describe('authors', () => {
  it('are added with the role kept as data, and shown without it', () => {
    expect(newAuthor()).toEqual({ name: '', role: authorRole })
    expect(authorRole).toBe('著者')
    expect(
      formatAuthors([
        { name: '夏目漱石', role: authorRole },
        { name: '鈴木一郎', role: '訳者' },
      ]),
    ).toBe('夏目漱石、鈴木一郎（訳者）')
  })
})
