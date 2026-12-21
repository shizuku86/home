import { useCallback, useEffect, useRef, useState } from 'react'
import { errorText } from '#/lib/error-text'
import { authClient } from '#/lib/auth-client'
import { bookSuggestions } from '#/lib/book-list/book-suggestions'
import { useLibraryCache } from '#/lib/library-cache-provider'
import { booksFetch } from '#/lib/library-route'
import { useSessionSettled } from '#/lib/session-check'
import { forgetBook, rememberBook } from '#/lib/recent-books'
import { readStored, writeStored } from '#/lib/stored'
import { toDraft } from './draft'
import { noSuggestions } from './types'
import type { Book, BookDraft, BookSuggestions } from './types'

import { textOf } from '#/lib/text/text'
import bookDetailText from '#/text/book-detail.gen'

const say = textOf(bookDetailText)
/**
 * The book on the detail page and its draft: shown at once from this tab's
 * memory, then fresh from the library, and kept only for the user it
 * belongs to. An edit left for another page carries on when it is back.
 */
export function useShownBook(bookId: string) {
  const cache = useLibraryCache()
  const session = authClient.useSession()
  const [book, setBook] = useState<Book>()
  const [draft, setDraft] = useState<BookDraft>()
  const [suggestions, setSuggestions] = useState<BookSuggestions>(noSuggestions)
  const [editing, setEditing] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string>()
  const [notice, setNotice] = useState<string>()
  const editingRef = useRef(editing)
  editingRef.current = editing
  // Whether this visit has shown a book yet: a kept one, or a fresh one.
  const shown = useRef(false)

  // Whose books are kept here: the signed-in user, or while that is still
  // being checked, the last one. Everything kept is per user, and what is
  // on screen goes when the user turns out to be someone else.
  const userId = session.data?.user.id
  const [owner, setOwner] = useState<string>()
  // Until the sign-in check has really run, the last user still holds.
  const settled = useSessionSettled(session)
  useEffect(() => {
    setOwner(
      userId ??
        (settled ? undefined : readStored<string>('local', 'last-user')),
    )
  }, [userId, settled])
  /** The owner of the book on screen, so it is never kept for another. */
  const shownFor = useRef<string | undefined>(undefined)
  const draftKey = useCallback(
    (who: string) => `draft:edit:${who}:${bookId}`,
    [bookId],
  )

  /** Shows a book, from this tab's memory or fresh from the API. */
  const show = useCallback(
    (found: Book, who: string) => {
      setBook(found)
      shownFor.current = who
      if (shown.current) {
        // A fresh copy behind a kept one: an edit in progress stays.
        if (!editingRef.current) setDraft(toDraft(found))
        return
      }
      shown.current = true
      setLoading(false)
      // An edit left for another page carries on where it stopped.
      const saved = readStored<BookDraft>('session', draftKey(who))
      if (saved) {
        setDraft({ ...toDraft(found), ...saved })
        setEditing(true)
        setNotice(say('use-shown-book.set-notice'))
      } else setDraft(toDraft(found))
    },
    [draftKey],
  )

  /** Takes the book off the screen, as for another user or a deleted one. */
  const clearShown = useCallback(() => {
    shown.current = false
    shownFor.current = undefined
    setBook(undefined)
    setDraft(undefined)
    setEditing(false)
    setNotice(undefined)
    setLoading(true)
  }, [])

  // Coming back to a book seen in this tab shows it at once, with the
  // suggestions from last time; the fresh copy follows.
  useEffect(() => {
    clearShown()
    // Suggestions are per user too: none until this user's arrive.
    setSuggestions(noSuggestions)
    if (!owner) return
    const kept = readStored<Book>('session', `book:${owner}:${bookId}`)
    if (kept) show(kept, owner)
  }, [bookId, owner, show, clearShown])
  // Kept only for the user it belongs to (these run after the reset above).
  useEffect(() => {
    if (book && owner && shownFor.current === owner) rememberBook(owner, book)
  }, [book, owner])
  useEffect(() => {
    if (editing && draft && owner && shownFor.current === owner)
      writeStored('session', draftKey(owner), draft)
  }, [draftKey, draft, editing, owner])

  // Keyed by the user, not the session object: that one is replaced each
  // time the tab regains focus, which reloaded the whole page. A read
  // started for another user or book is dropped, answer and all.
  useEffect(() => {
    if (!userId || owner !== userId) return
    const controller = new AbortController()
    const json = async <T>(response: Response | undefined) =>
      response?.ok ? ((await response.json()) as T) : undefined
    // With the book list already here, the suggestions come from it and
    // the four reads for them are skipped.
    const listed = cache.getSnapshot().data
    void (async () => {
      if (!shown.current) setLoading(true)
      try {
        const options = {
          credentials: 'include' as const,
          signal: controller.signal,
        }
        const [
          response,
          seriesResponse,
          tagsResponse,
          locationsResponse,
          authorsResponse,
        ] = await Promise.all([
          booksFetch(`/${bookId}`, options),
          ...['series', 'tags', 'locations', 'authors'].map((path) =>
            listed ? undefined : booksFetch(`/${path}`, options),
          ),
        ])
        const [found, series, tags, locations, authors] = await Promise.all([
          json<Book>(response),
          json<{ name: string }[]>(seriesResponse),
          json<string[]>(tagsResponse),
          json<string[]>(locationsResponse),
          json<string[]>(authorsResponse),
        ])
        if (controller.signal.aborted) return
        // The list may be from an earlier visit: this book as just read
        // replaces its copy there, so its own names are never missing.
        const fromList = listed
          ? bookSuggestions(
              found
                ? [found, ...listed.filter((item) => item.id !== found.id)]
                : listed,
            )
          : undefined
        setSuggestions((current) => ({
          series:
            series?.map((item) => item.name) ??
            fromList?.series ??
            current.series,
          tags: tags ?? fromList?.tags ?? current.tags,
          locations: locations ?? fromList?.locations ?? current.locations,
          authors: authors ?? fromList?.authors ?? current.authors,
        }))
        if (response.status === 404) {
          // Deleted elsewhere: the kept copy goes too.
          forgetBook(userId, bookId)
          writeStored('session', draftKey(userId), undefined)
          clearShown()
          throw new Error(say('use-shown-book.error'))
        }
        if (!found) throw new Error(say('use-shown-book.error-2'))
        show(found, userId)
      } catch (cause) {
        if (controller.signal.aborted) return
        // A kept copy stays on screen; the error says it may be stale.
        setError(errorText(cause, say('use-shown-book.error-2')))
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    })()
    return () => controller.abort()
  }, [bookId, userId, owner, show, clearShown, cache, draftKey])

  /** Forgets the edit kept for this tab. */
  const dropKeptDraft = () => {
    if (owner) writeStored('session', draftKey(owner), undefined)
  }
  /** A change saved from the page: shown, and the list read again. */
  const changed = (updated: Book) => {
    cache.invalidate()
    setBook(updated)
    setDraft(toDraft(updated))
  }

  return {
    owner,
    book,
    draft,
    suggestions,
    editing,
    loading,
    error,
    notice,
    setDraft,
    setError,
    setNotice,
    changed,
    /** A change with new tags, offered from then on. */
    tagged: (updated: Book) => {
      changed(updated)
      setSuggestions((current) => ({
        ...current,
        tags: [...new Set([...updated.tags, ...current.tags])],
      }))
    },
    /** The reading note saved: the draft is left as it is. */
    noted: (updated: Book) => {
      cache.invalidate()
      setBook(updated)
    },
    startEditing: () => {
      setEditing(true)
      setNotice(undefined)
    },
    cancelEditing: () => {
      if (book) setDraft(toDraft(book))
      setEditing(false)
      dropKeptDraft()
      setError(undefined)
    },
    /** The edit saved. */
    saved: (updated: Book) => {
      changed(updated)
      setEditing(false)
      dropKeptDraft()
      setNotice(say('use-shown-book.set-notice-2'))
    },
    /** The book deleted: nothing of it is kept. */
    deleted: () => {
      cache.invalidate()
      if (owner) forgetBook(owner, bookId)
    },
  }
}
