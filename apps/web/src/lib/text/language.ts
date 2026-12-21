// The language the pages are shown in. Only Japanese is written so far;
// another is added as a `text/<language>/` folder (docs/text.md).

export type Language = 'ja'

export const currentLanguage = (): Language => 'ja'
