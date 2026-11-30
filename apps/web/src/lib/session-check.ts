import { useRef } from 'react'

/** Set once any part of the page has seen the check under way. */
let checkSeen = false

/**
 * Whether the sign-in check has really run. Right after a page loads there
 * is no session before the check has even started, which looks like being
 * signed out but is not: treated as such, it showed the sign-in page for a
 * moment and threw away what was kept in the browser.
 *
 * Remembered for the whole page, not per component: a page opened after
 * the check finished never sees it under way itself.
 */
export function useSessionSettled(session: {
  isPending: boolean
  data?: unknown
}) {
  const seen = useRef(false)
  if (session.isPending) {
    seen.current = true
    checkSeen = true
  }
  if (session.isPending) return false
  return !!session.data || seen.current || checkSeen
}
