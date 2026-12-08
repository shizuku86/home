import { describe, expect, it } from 'vitest'

import { newestFirst } from './newest-first'
import { readRecordRequest, recordIdOf } from './record-request'

describe('readRecordRequest', () => {
  it('reads the route without trailing slashes, the query and the body', () => {
    const read = readRecordRequest('PATCH', '/a%20b/?limit=5', { x: 1 })
    expect(read.route).toBe('/a%20b')
    expect(read.query.get('limit')).toBe('5')
    expect(read.input).toEqual({ x: 1 })
    expect(readRecordRequest('GET', '').route).toBe('')
    expect(readRecordRequest('GET', '').input).toEqual({})
  })

  it('leaves out a body that is not a JSON object', () => {
    expect(readRecordRequest('POST', '', [1]).input).toBeUndefined()
    expect(readRecordRequest('POST', '/x', 'text')).toMatchObject({
      route: '/x',
      input: undefined,
    })
  })
})

describe('recordIdOf', () => {
  it('names the record of `/{id}` and `/{id}/{action}`, decoded', () => {
    expect(recordIdOf('/a%20b')).toBe('a b')
    expect(recordIdOf('/x/acknowledge', 'acknowledge')).toBe('x')
    expect(recordIdOf('/x/acknowledge')).toBeUndefined()
    expect(recordIdOf('/x', 'acknowledge')).toBeUndefined()
    expect(recordIdOf('')).toBeUndefined()
  })
})

describe('newestFirst', () => {
  it('orders by time, then the latest made, then by ID, newest first', () => {
    const rows: [string, { value: { at: string; createdAt: number } }][] = [
      ['a', { value: { at: '2026-01-01', createdAt: 1 } }],
      ['b', { value: { at: '2026-01-02', createdAt: 1 } }],
      ['c', { value: { at: '2026-01-01', createdAt: 2 } }],
      ['d', { value: { at: '2026-01-01', createdAt: 1 } }],
    ]
    expect(rows.sort(newestFirst((v) => v.at)).map(([id]) => id)).toEqual([
      'b',
      'c',
      'd',
      'a',
    ])
  })
})
