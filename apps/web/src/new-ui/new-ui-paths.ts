/**
 * Whether a path is one of the old UI's pages (docs/new-ui.md): kept
 * under /old, in their own frame, since the new UI took the site's root.
 */
export const inOldUi = (pathname: string) =>
  pathname === '/old' || pathname.startsWith('/old/')

/**
 * Whether a path is one of the new UI's pages, which draw their own frame:
 * every page but the old ones, the login and an invite's sign-up.
 */
export const inNewUi = (pathname: string) =>
  !inOldUi(pathname) && pathname !== '/login' && !pathname.startsWith('/i/')
