/**
 * Whether `error` says a split file of the page could not be loaded: a tab
 * opened before a deploy asks for the old version's files, which are gone.
 * Chrome, Firefox and Safari word it differently; Vite adds its own for CSS.
 */
export function isStaleBuildError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error)
  return /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Unable to preload CSS/i.test(
    message,
  )
}
