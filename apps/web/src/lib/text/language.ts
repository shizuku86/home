import { createIsomorphicFn } from '@tanstack/react-start'
import { getCookie } from '@tanstack/react-start/server'
import { languages } from '../../text/languages.gen'
import { languageCookie, languageOfCookies } from './language-cookie'

// The language the pages are shown in: chosen on this device (設定 → 言語),
// else Japanese. Only the languages written in `text/<language>/web/` can
// be chosen (docs/text.md).
//
// The choice is a cookie, not browser storage: the server renders the page
// in it too, so the page it sends and the one the browser takes over show
// the same text. Signing out keeps it.

export type Language = (typeof languages)[number]

const known = (value: unknown): value is Language =>
  (languages as readonly unknown[]).includes(value)

const chosen = createIsomorphicFn()
  .server(() => {
    try {
      return getCookie(languageCookie)
    } catch {
      // Outside a request (the unit tests): no choice to read.
      return undefined
    }
  })
  .client(() => languageOfCookies(document.cookie))

/** The language chosen on this device; Japanese if none, or not known. */
export function currentLanguage(): Language {
  const language = chosen()
  return known(language) ? language : 'ja'
}

/**
 * Chooses the language and shows the page again in it: the pages read
 * their text as they render. Choosing the one shown changes nothing.
 */
export function chooseLanguage(language: Language) {
  const shown: string = currentLanguage()
  if (language === shown) return
  const secure = window.location.protocol === 'https:' ? '; Secure' : ''
  document.cookie = `${languageCookie}=${language}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`
  window.location.reload()
}

export { languages }
