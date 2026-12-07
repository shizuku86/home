/** The cookies of one browser (or one signed-in user), as a jar keeps them. */
export class CookieJar {
  private cookies = new Map<string, string>()

  /** The `Cookie` header to send; empty when there are none. */
  header() {
    return [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ')
  }

  /** Keeps what a response set, and drops what it expired. */
  take(response: Response) {
    for (const line of response.headers.getSetCookie()) {
      const [pair, ...attributes] = line.split(';')
      const at = pair.indexOf('=')
      const name = pair.slice(0, at).trim()
      const value = pair.slice(at + 1).trim()
      const expired = attributes.some((a) => /^\s*max-age=0\s*$/i.test(a))
      if (expired || !value) this.cookies.delete(name)
      else this.cookies.set(name, value)
    }
  }

  clear() {
    this.cookies.clear()
  }
}
