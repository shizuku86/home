/**
 * The barcode of Japanese magazines (定期刊行物JANコード, JPO 2025 guide):
 *
 *   491 X ZZZZZ VV Y C   +  0 PPPP
 *
 * - `491`: the flag for periodicals.
 * - `X`: the tens digit of the year (from issues of 2026-01 on); `0`
 *   before, when only `Y` gave the year (so a code came back every ten
 *   years).
 * - `ZZZZZ`: the 雑誌コード, one per magazine title.
 * - `VV`: the month of the issue (or its number, for a few magazines).
 * - `Y`: the last digit of the year. `C`: the EAN check digit.
 * - The 5-digit add-on: `0` and the price before tax (`0000` from 10,000円).
 *
 * Nothing here asks anyone: the magazine's name comes from the user (and
 * from issues of it registered before).
 */
export interface MagazineCode {
  /** The 13 digits of the main barcode. */
  jan: string
  /** The 5-digit 雑誌コード. */
  code: string
  year: number
  /** The `VV` digits: the month for most magazines. */
  issue: number
  /** The week of the month (1-5) of a weekly magazine. */
  week: number | null
  /** 増刊・別冊: an issue outside the regular ones. */
  extra: boolean
  /** The price before tax, from the add-on (none read, or 10,000円 or more). */
  priceExTax: number | null
}

/** The last year the old codes (`X` = 0) were printed for. */
const lastOldYear = 2025

/** Shape check for routing a scanned barcode (no check digit). */
export function looksLikeMagazineCode(value: string) {
  return /^491\d{10}(\d{5})?$/.test(value)
}

function validEan13(value: string) {
  const sum = value
    .slice(0, 12)
    .split('')
    .reduce(
      (total, digit, index) =>
        total + Number(digit) * (index % 2 === 0 ? 1 : 3),
      0,
    )
  return (10 - (sum % 10)) % 10 === Number(value[12])
}

/** Weekly magazines (隔週刊・月2回刊 too): the first digit 2 or 3, or 82-84, 88. */
function isWeekly(code: string) {
  return /^[23]/.test(code) || /^8[2348]/.test(code)
}

/**
 * Reads a scanned magazine code: 13 digits, or 18 with the add-on. The
 * add-on may also come on its own (`addOn`), as a camera reads it.
 */
export function parseMagazineCode(
  value: string,
  addOn?: string | null,
): MagazineCode | null {
  const digits = value.replace(/[-\s]/g, '')
  if (!looksLikeMagazineCode(digits)) return null
  const jan = digits.slice(0, 13)
  if (!validEan13(jan)) return null
  const extension = digits.length === 18 ? digits.slice(13) : addOn
  const tens = Number(jan[3])
  const ones = Number(jan[11])
  // An old code names the year only by its last digit: the latest year
  // with it before the new codes began (it can be corrected).
  const year =
    tens === 0
      ? lastOldYear - ((lastOldYear - ones + 10) % 10)
      : 2000 + tens * 10 + ones
  const code = jan.slice(4, 9)
  const last = Number(code[4])
  const weekly = isWeekly(code)
  const price =
    extension && /^0\d{4}$/.test(extension) ? Number(extension.slice(1)) : null
  return {
    jan,
    code,
    year,
    issue: Number(jan.slice(9, 11)),
    week: weekly && last >= 1 && last <= 5 ? last : null,
    // Monthly: the regular issues have an odd last digit, 増刊 one more;
    // weekly: 6 to 9.
    extra: weekly ? last === 0 || last >= 6 : last % 2 === 0,
    priceExTax: price ? price : null,
  }
}

/**
 * The magazine an issue belongs to, the same for its 増刊 and (for a weekly
 * one) every week: issues with the same key are one magazine.
 */
export function magazineKey(code: string) {
  if (!/^\d{5}$/.test(code)) return code
  if (isWeekly(code)) return code.slice(0, 4)
  const last = Number(code[4])
  // 増刊 is the regular code plus one; a regular one ending in 9 moves the
  // digit before, so its 増刊 ends in 0.
  if (last % 2 === 1) return code
  return String(Number(code) - 1).padStart(5, '0')
}

/** How the issue is called: `2026年1月号`, `2026年1月 第3週号`, `増刊`. */
export function issueLabel(
  magazine: Pick<MagazineCode, 'year' | 'issue' | 'week' | 'extra'>,
) {
  const { year, issue, week, extra } = magazine
  const base =
    issue >= 1 && issue <= 12
      ? week
        ? `${year}年${issue}月 第${week}週号`
        : `${year}年${issue}月号`
      : `${year}年 第${issue}号`
  return extra ? `${base} 増刊` : base
}

/** The issue's month as a published date (`2026-01`), or its year. */
export function issueDate(magazine: Pick<MagazineCode, 'year' | 'issue'>) {
  return magazine.issue >= 1 && magazine.issue <= 12
    ? `${magazine.year}-${String(magazine.issue).padStart(2, '0')}`
    : String(magazine.year)
}

/** The printed form under the barcode: `雑誌 09971-01`. */
export function printedMagazineCode(magazine: { code: string; issue: number }) {
  return `雑誌 ${magazine.code}-${String(magazine.issue).padStart(2, '0')}`
}
