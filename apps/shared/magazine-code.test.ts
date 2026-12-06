import { describe, expect, it } from 'vitest'

import {
  issueDate,
  issueLabel,
  looksLikeMagazineCode,
  magazineKey,
  parseMagazineCode,
  printedMagazineCode,
} from './magazine-code'

// The examples are the JPO's (雑誌コード管理センター, 2025 guide and the
// 2024-12 notice of the change).

describe('magazine codes', () => {
  it('reads the new codes: the year from both digits, the price from the add-on', () => {
    expect(parseMagazineCode('4912099710165', '00952')).toEqual({
      jan: '4912099710165',
      code: '09971',
      year: 2026,
      issue: 1,
      week: null,
      extra: false,
      priceExTax: 952,
    })
    // The add-on read in one with the code, as some readers send it.
    expect(parseMagazineCode('491210097016801000')).toMatchObject({
      code: '10097',
      year: 2026,
      issue: 1,
      priceExTax: 1000,
    })
    expect(parseMagazineCode('4913159290405', '01000')).toMatchObject({
      code: '15929',
      year: 2030,
      issue: 4,
    })
  })

  it('places an old code (no tens digit) in the last ten years before the change', () => {
    expect(parseMagazineCode('4910100970164')?.year).toBe(2016)
    const code = (ones: number) => {
      const body = `49101009701${ones}`
      const sum = body
        .split('')
        .reduce((t, d, i) => t + Number(d) * (i % 2 ? 3 : 1), 0)
      return `${body}${(10 - (sum % 10)) % 10}`
    }
    expect(parseMagazineCode(code(5))?.year).toBe(2025)
    expect(parseMagazineCode(code(0))?.year).toBe(2020)
  })

  it('refuses what is not a magazine code, or a misread one', () => {
    expect(parseMagazineCode('9784101010014')).toBeNull()
    expect(parseMagazineCode('4912099710166')).toBeNull()
    expect(parseMagazineCode('491209971016')).toBeNull()
    expect(looksLikeMagazineCode('4912099710165')).toBe(true)
    expect(looksLikeMagazineCode('491209971016500952')).toBe(true)
    expect(looksLikeMagazineCode('9784101010014')).toBe(false)
    // An add-on without the leading 0, or 0000 (10,000円 or more): no price.
    expect(parseMagazineCode('4912099710165', '10952')?.priceExTax).toBeNull()
    expect(parseMagazineCode('4912099710165', '00000')?.priceExTax).toBeNull()
  })

  it('tells weekly issues, 増刊 and the magazine they belong to', () => {
    const issue = (code: string) => {
      const body = `4912${code}016`
      const sum = body
        .split('')
        .reduce((t, d, i) => t + Number(d) * (i % 2 ? 3 : 1), 0)
      return parseMagazineCode(`${body}${(10 - (sum % 10)) % 10}`)!
    }
    expect(issue('20013')).toMatchObject({ week: 3, extra: false })
    expect(issue('20017')).toMatchObject({ week: null, extra: true })
    expect(issue('09972')).toMatchObject({ week: null, extra: true })
    expect(magazineKey('20013')).toBe(magazineKey('20017'))
    expect(magazineKey('09972')).toBe('09971')
    expect(magazineKey('09980')).toBe('09979')
    expect(magazineKey('09971')).toBe('09971')
  })

  it('names the issue as people do', () => {
    const base = { year: 2026, issue: 1, week: null, extra: false }
    expect(issueLabel(base)).toBe('2026年1月号')
    expect(issueLabel({ ...base, week: 3 })).toBe('2026年1月 第3週号')
    expect(issueLabel({ ...base, extra: true })).toBe('2026年1月号 増刊')
    expect(issueLabel({ ...base, issue: 40 })).toBe('2026年 第40号')
    expect(issueDate(base)).toBe('2026-01')
    expect(issueDate({ year: 2026, issue: 40 })).toBe('2026')
    expect(printedMagazineCode({ code: '09971', issue: 1 })).toBe(
      '雑誌 09971-01',
    )
  })
})
