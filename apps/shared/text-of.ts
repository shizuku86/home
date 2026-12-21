// Reading the text of one area (`text/<language>/<app>/<area>.lang`,
// docs/text.md), in the language shown, as a function of its key. Each app
// binds it to how it knows the language (`textOf` in the app).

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

/**
 * The text of `area` in the language `language()` names (Japanese if not
 * given); a key that language does not have is shown in Japanese.
 */
export function textIn<T extends { ja: Table }>(
  area: T,
  language: () => string = () => 'ja',
) {
  return function text<TKey extends keyof T['ja'] & string>(
    key: TKey,
    ...[values]: Values<T['ja'][TKey]>
  ): string {
    const tables: Partial<Record<string, Partial<Table>>> = area
    const written = tables[language()]?.[key] ?? area.ja[key]
    if (!values) return written
    const given = values as Record<string, string | number>
    return written.replace(
      /\{([A-Za-z][A-Za-z0-9]*)\}/g,
      (whole, name: string) => (name in given ? String(given[name]) : whole),
    )
  }
}
