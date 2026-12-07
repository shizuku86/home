import { parseMagazineCode } from '../../../../shared/magazine-code'

/**
 * What makes a book a magazine issue (雑誌, see shared/magazine-code): it
 * has no ISBN; its 誌名 is the series name and its 号 the volume.
 */
export interface StoredMagazine {
  /** The 5-digit 雑誌コード. */
  code: string
  /** The 13 digits of its barcode, when it was read. */
  jan: string | null
  year: number
  /** The month (or number) of the issue. */
  issue: number
  /** The week of the month of a weekly magazine. */
  week: number | null
  /** 増刊・別冊. */
  extra: boolean
}

/** A magazine issue as sent, checked; undefined if anything is off. */
export function magazineOf(value: unknown): StoredMagazine | undefined {
  if (typeof value !== 'object' || value === null) return undefined
  const m = value as Record<string, unknown>
  const int = (v: unknown, min: number, max: number) =>
    typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max
  const jan = m.jan === undefined || m.jan === null ? null : m.jan
  if (
    typeof m.code !== 'string' ||
    !/^\d{5}$/.test(m.code) ||
    !int(m.year, 1900, 2099) ||
    !int(m.issue, 0, 99) ||
    !(m.week === undefined || m.week === null || int(m.week, 1, 5)) ||
    !(m.extra === undefined || typeof m.extra === 'boolean')
  )
    return undefined
  const magazine: StoredMagazine = {
    code: m.code,
    jan: null,
    year: m.year as number,
    issue: m.issue as number,
    week: (m.week as number | null | undefined) ?? null,
    extra: m.extra ?? false,
  }
  // A barcode kept must be one, and say the same issue. An old one (no
  // tens digit of the year) gives only the year's last digit: the year can
  // be corrected within it.
  if (jan !== null) {
    const read = typeof jan === 'string' ? parseMagazineCode(jan) : null
    if (
      read?.jan !== jan ||
      read.code !== magazine.code ||
      read.issue !== magazine.issue ||
      read.week !== magazine.week ||
      read.extra !== magazine.extra ||
      (read.jan[3] === '0'
        ? read.year % 10 !== magazine.year % 10
        : read.year !== magazine.year)
    )
      return undefined
    magazine.jan = read.jan
  }
  return magazine
}

/** Whether two records are the same issue: the same 雑誌コード, year and 号. */
export function sameIssue(a: StoredMagazine, b: StoredMagazine) {
  return a.code === b.code && a.year === b.year && a.issue === b.issue
}
