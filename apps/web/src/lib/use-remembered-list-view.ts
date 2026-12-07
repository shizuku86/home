import { useEffect, useRef } from 'react'
import {
  bookGenres,
  readingStatuses,
} from '../../../shared/book-classification'
import { parseBookListView } from '#/lib/book-list/book-list-view'
import type { BookListView } from '#/lib/book-list/book-list-view'
import {
  isDefaultView,
  recallListView,
  rememberListView,
} from '#/lib/library-view-memory'

/**
 * Coming back from a book restores the sort and filters the list had, as
 * long as the user has not left the library; each later view is kept.
 */
export function useRememberedListView(
  view: BookListView,
  restore: (view: BookListView) => void,
) {
  const skipNextSave = useRef(false)
  useEffect(() => {
    const saved = recallListView()
    if (!saved || !isDefaultView(view)) return
    const restored = parseBookListView(saved, {
      statuses: readingStatuses,
      genres: bookGenres,
    })
    if (isDefaultView(restored)) return
    skipNextSave.current = true
    restore(restored)
    // Only on arrival: later changes come from the list itself.
  }, [])
  useEffect(() => {
    if (skipNextSave.current) {
      skipNextSave.current = false
      return
    }
    rememberListView(view)
  }, [view])
}
