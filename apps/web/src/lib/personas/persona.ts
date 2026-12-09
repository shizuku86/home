// Personas (顔, docs/accounts-design.md A2): the accounts a user acts as.
// The first persona is the user; the ones after it are added accounts.

export interface Persona {
  id: string
  handle: string
  name: string
  bio: string
  iconUrl: string | null
  first: boolean
  /** Shown to anyone at portfolio.shizuku86.com/@handle (A3). */
  public: boolean
}

/** Where a public account's page is. */
export const portfolioOrigin = 'https://portfolio.shizuku86.com'

/** Handles: lowercase ASCII letters, digits and `_`, 3 to 20 long. */
export const handlePattern = /^[a-z0-9_]{3,20}$/
