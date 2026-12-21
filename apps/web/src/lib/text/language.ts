import { languages } from '../../text/languages.gen'

// The language the pages are shown in: chosen on this device (設定 → 言語),
// else Japanese. Only the languages written in `text/<language>/web/` can
// be chosen (docs/text.md).

export type Language = (typeof languages)[number]

/** Kept apart from the signed-in user's values: signing out keeps it. */
const storageKey = 'shizuku86-language'

const known = (value: unknown): value is Language =>
  (languages as readonly unknown[]).includes(value)

/** The language chosen on this device; Japanese on the server. */
export function currentLanguage(): Language {
  try {
    const chosen =
      typeof window === 'undefined'
        ? null
        : window.localStorage.getItem(storageKey)
    return known(chosen) ? chosen : 'ja'
  } catch {
    return 'ja'
  }
}

/**
 * Chooses the language and shows the page again in it: the pages read
 * their text once, as they load.
 */
export function chooseLanguage(language: Language) {
  const shown: string = currentLanguage()
  if (language === shown) return
  try {
    window.localStorage.setItem(storageKey, language)
  } catch {
    // Storage blocked: the choice lasts only this page.
  }
  window.location.reload()
}

export { languages }
