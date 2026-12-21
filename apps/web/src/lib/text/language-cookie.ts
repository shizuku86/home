/** The cookie the language chosen is kept in (language.ts). */
export const languageCookie = 'shizuku86-language'

/** The language cookie's value in a `document.cookie` string, if any. */
export function languageOfCookies(cookies: string) {
  for (const pair of cookies.split(';')) {
    const at = pair.indexOf('=')
    if (at < 0) continue
    if (pair.slice(0, at).trim() === languageCookie)
      return pair.slice(at + 1).trim()
  }
  return undefined
}
