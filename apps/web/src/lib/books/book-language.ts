/** The languages a book can be in, with their names on screen. */
export const languageLabels = {
  ja: '日本語',
  ko: '韓国語',
  en: '英語',
  other: 'その他',
} as const

export type Language = keyof typeof languageLabels

/** In the order they are offered. */
export const bookLanguages = Object.keys(languageLabels) as Language[]

/** The language `value` names, or undefined when it names none. */
export const languageOf = (value: unknown) =>
  bookLanguages.find((language) => language === value)
