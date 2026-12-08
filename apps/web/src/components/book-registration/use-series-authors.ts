import { useRef, useState } from 'react'
import type { Dispatch, RefObject, SetStateAction } from 'react'
import type { Contributor } from '../../../../shared/book-contributors'
import { booksFetch } from '#/lib/library-route'
import type { RegistrationDraft } from './registration-draft'

/**
 * Authors taken over from the series' earlier volumes, and the authors they
 * replaced: put back when the series is changed, as the taken-over ones then
 * no longer apply.
 */
export function useSeriesAuthors(
  draftRef: RefObject<RegistrationDraft>,
  setDraft: Dispatch<SetStateAction<RegistrationDraft>>,
) {
  const [inherited, setInherited] = useState(false)
  const replaced = useRef<Contributor[]>([])

  /** Forgets them, as for another book. */
  function forget() {
    setInherited(false)
    replaced.current = []
  }

  /** As a lookup found them: `catalogAuthors` are the catalog's own. */
  function fromLookup(
    inheritedByLookup: boolean,
    catalogAuthors: Contributor[],
  ) {
    setInherited(inheritedByLookup)
    replaced.current = catalogAuthors
  }

  /**
   * Copies the authors and roles of the series' latest volume. 'none' when
   * no volume has any; 'moved on' when the form changed series or book
   * while they were loading. Throws when they cannot be read.
   */
  async function inherit(): Promise<'inherited' | 'none' | 'moved on'> {
    const series = draftRef.current.seriesName.trim()
    const isbn = draftRef.current.isbn
    const params = new URLSearchParams({ name: series })
    const response = await booksFetch(`/series/authors?${params}`, {
      credentials: 'include',
    })
    if (!response.ok) throw new Error()
    const authors = (await response.json()) as Contributor[]
    const current = draftRef.current
    if (current.seriesName.trim() !== series || current.isbn !== isbn)
      return 'moved on'
    if (authors.length === 0) return 'none'
    replaced.current = current.authors
    setDraft((draft) => ({ ...draft, authors }))
    setInherited(true)
    return 'inherited'
  }

  /** A series typed: authors taken over from another series are put back. */
  function changeSeries(seriesName: string) {
    setDraft((draft) => ({ ...draft, seriesName }))
    if (inherited) {
      setInherited(false)
      const authors = replaced.current
      setDraft((draft) => ({ ...draft, authors }))
    }
  }

  return { inherited, forget, fromLookup, inherit, changeSeries }
}
