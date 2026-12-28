/** The page where ChatGPT is allowed: the one login goes back to. */
const connectPath = '/connect/chatgpt'

/**
 * The login page as linked from a page that needs a signed-in user: to
 * come back to ChatGPT's request, or, from any other page, plain.
 */
export const loginFrom = (page: { pathname: string; search: string }) =>
  page.pathname === connectPath && page.search
    ? `/login?${new URLSearchParams({ next: connectPath + page.search }).toString()}`
    : '/login'

/**
 * Where to go once signed in, of the login page's address; undefined for
 * home. Only the page above, so a link cannot send anyone elsewhere.
 */
export function pageAfterLogin(search: string) {
  const next = new URLSearchParams(search).get('next')
  return next?.startsWith(`${connectPath}?`) ? next : undefined
}
