import type { Language } from './language'
import { currentLanguage } from './language'

// The page text, read from `text/<language>/<area>.lang` (docs/text.md).

type Table = Readonly<Record<string, string>>

/** The names a text takes, written in it as `{name}`. */
type Names<TText extends string> =
  TText extends `${string}{${infer TName}}${infer TRest}`
    ? TName | Names<TRest>
    : never

/** What a text needs given: nothing, or a value for each name. */
type Values<TText extends string> = [Names<TText>] extends [never]
  ? []
  : [values: Record<Names<TText>, string | number>]

/** The text of one area, in the language shown, as a function of its key. */
export function textOf<
  T extends { ja: Table } & Partial<Record<Language, Table>>,
>(area: T) {
  return function text<TKey extends keyof T['ja'] & string>(
    key: TKey,
    ...[values]: Values<T['ja'][TKey]>
  ): string {
    // A language without the key shows it in Japanese.
    const tables: Partial<Record<string, Partial<Table>>> = area
    const written = tables[currentLanguage()]?.[key] ?? area.ja[key]
    if (!values) return written
    const given = values as Record<string, string | number>
    return written.replace(
      /\{([A-Za-z][A-Za-z0-9]*)\}/g,
      (whole, name: string) => (name in given ? String(given[name]) : whole),
    )
  }
}
