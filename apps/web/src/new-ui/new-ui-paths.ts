/**
 * Whether a path is one of the new UI's pages (試作, docs/new-ui.md): they
 * live under /new and draw their own frame, apart from the current one.
 */
export const inNewUi = (pathname: string) =>
  pathname === '/new' || pathname.startsWith('/new/')
