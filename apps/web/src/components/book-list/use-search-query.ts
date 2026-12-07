import { useEffect, useRef, useState } from 'react'

import type { BookListView } from '#/lib/book-list/book-list-view'

/**
 * The search box's own text. Writing every keystroke to the URL re-rendered
 * the field with a stale value mid-composition, so Japanese input doubled.
 * The URL follows once typing pauses and conversion ends.
 */
export function useSearchQuery(
  view: BookListView,
  onViewChange: (view: BookListView) => void,
) {
  const [query, setQuery] = useState(view.q ?? '')
  const composing = useRef(false)
  const pushedQuery = useRef(view.q ?? '')
  const latestView = useRef(view)
  latestView.current = view
  const latestOnViewChange = useRef(onViewChange)
  latestOnViewChange.current = onViewChange
  // Bumped when conversion ends, so the URL update runs even if the text
  // did not change after the last keystroke.
  const [composeEnded, setComposeEnded] = useState(0)
  useEffect(() => {
    // Changed from outside (clearing filters, back/forward): show it.
    const next = view.q ?? ''
    if (next !== pushedQuery.current) {
      pushedQuery.current = next
      setQuery(next)
    }
  }, [view.q])
  useEffect(() => {
    if (composing.current || query === pushedQuery.current) return
    const timer = setTimeout(() => {
      pushedQuery.current = query
      latestOnViewChange.current({
        ...latestView.current,
        q: query || undefined,
      })
    }, 300)
    return () => clearTimeout(timer)
  }, [query, composeEnded])

  return {
    query,
    /** The input's handlers. */
    input: {
      value: query,
      onChange: (event: React.ChangeEvent<HTMLInputElement>) =>
        setQuery(event.target.value),
      onCompositionStart: () => {
        composing.current = true
      },
      onCompositionEnd: (event: React.CompositionEvent<HTMLInputElement>) => {
        composing.current = false
        setQuery(event.currentTarget.value)
        setComposeEnded((count) => count + 1)
      },
    },
    /** Empties the box along with the URL, which the caller changes. */
    clear: () => {
      pushedQuery.current = ''
      setQuery('')
    },
  }
}
