// Whether the user agreed, on this device, to records being sent to an AI
// (docs/consult.md). Nothing is sent before; each account agrees by itself.

const keyOf = (user: string) => `consult-consent:v1:${user}`

export function hasConsented(user: string) {
  try {
    return localStorage.getItem(keyOf(user)) === 'yes'
  } catch {
    return false
  }
}

/** Keeps the answer; false when this browser would not. */
export function keepConsent(user: string, consented: boolean) {
  try {
    if (consented) localStorage.setItem(keyOf(user), 'yes')
    else localStorage.removeItem(keyOf(user))
    return true
  } catch {
    return false
  }
}
