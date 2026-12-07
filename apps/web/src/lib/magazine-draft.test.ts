import { describe, expect, it } from 'vitest'

import type { ListedBook } from './library-cache'
import {
  blankIssue,
  earlierIssue,
  issueRequest,
  numbersOf,
  withLabel,
  withListPrice,
} from './magazine-draft'

const issue = (
  code: string,
  createdAt: string,
  seriesName: string,
): ListedBook =>
  ({
    id: createdAt,
    title: seriesName,
    seriesName,
    createdAt,
    magazine: {
      code,
      jan: null,
      year: 2026,
      issue: 1,
      week: null,
      extra: false,
    },
  }) as unknown as ListedBook

describe('the magazine form', () => {
  it('starts on this month, and names the issue until a name is typed', () => {
    const draft = withLabel(blankIssue(new Date(2026, 11, 6)))
    expect(draft).toMatchObject({ year: '2026', issue: '12' })
    expect(draft.label).toBe('2026年12月号')
    expect(withLabel({ ...draft, issue: '1', week: 3 }).label).toBe(
      '2026年1月 第3週号',
    )
    const typed = { ...draft, label: '新年特大号', labelTyped: true }
    expect(withLabel({ ...typed, issue: '1' }).label).toBe('新年特大号')
    // Nothing named from a year or month out of range.
    expect(numbersOf({ ...draft, issue: '100' })).toBeNull()
    expect(withLabel({ ...draft, year: '26' }).label).toBe('')
  })

  it('takes the name from the latest issue of the same magazine, 増刊 too', () => {
    const magazines = [
      issue('09971', '2026-01-01', '旧誌名'),
      issue('09971', '2026-02-01', '新誌名'),
      issue('12345', '2026-03-01', '別の雑誌'),
    ]
    expect(earlierIssue(magazines, '09971')?.seriesName).toBe('新誌名')
    expect(earlierIssue(magazines, '09972')?.seriesName).toBe('新誌名')
    expect(earlierIssue(magazines, '55555')).toBeUndefined()
  })

  it('uses the price read as the new copy’s, unless one is set or it is used', () => {
    const draft = blankIssue()
    expect(withListPrice(draft, 952).price).toEqual({
      kind: 'amount',
      text: '952',
    })
    const typed = { ...draft, price: { kind: 'amount' as const, text: '500' } }
    expect(withListPrice(typed, 952).price.text).toBe('500')
    const used = { ...draft, acquisitionCondition: 'used' as const }
    expect(withListPrice(used, 952).price.text).toBe('')
    expect(withListPrice(draft, 952).listPrice).toBe('952')
  })

  it('sends the issue as a book with its 雑誌コード', () => {
    const draft = withListPrice(
      withLabel({
        ...blankIssue(new Date(2026, 0, 1)),
        jan: '4912099710165',
        code: '09971',
        name: ' 雑誌 ',
        locationName: '棚',
      }),
      952,
    )
    expect(issueRequest(draft, numbersOf(draft)!)).toEqual({
      magazine: {
        code: '09971',
        jan: '4912099710165',
        year: 2026,
        issue: 1,
        week: null,
        extra: false,
      },
      title: '雑誌 2026年1月号',
      seriesName: '雑誌',
      volumeNumber: '2026年1月号',
      publisher: null,
      publishedDate: '2026-01',
      listPriceExTax: 952,
      readingStatus: 'unread',
      locationName: '棚',
      copies: [
        {
          format: 'paper',
          quantity: 1,
          status: 'owned',
          acquisitionCondition: 'new',
          purchasePrice: 952,
        },
      ],
    })
    expect(
      issueRequest({ ...draft, listPrice: 'abc' }, numbersOf(draft)!)
        .listPriceExTax,
    ).toBeNull()
  })
})
