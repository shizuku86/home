import { currentLanguage } from './language'
import type { Language } from './language'
import { languageCookie } from './language-cookie'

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
