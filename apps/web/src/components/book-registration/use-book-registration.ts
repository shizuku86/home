import { useEffect, useRef, useState } from 'react'
import { errorText } from '#/lib/error-text'
import type { Contributor } from '../../../../shared/book-contributors'
import { inferGenre } from '../../../../shared/book-classification'
import type { BookGenre } from '../../../../shared/book-classification'
import { looksLikePriceCode } from '../../../../shared/price-code'
import { useLibraryCache } from '#/lib/library-cache-provider'
import { booksFetch } from '#/lib/library-route'
import { readStored, writeStored } from '#/lib/stored'
import {
  draftForUnknown,
  draftFromLookup,
  emptyDraft,
  messageFromResponse,
  missingFields,
  priceFromCode,
  registrationRequest,
} from './registration-draft'
import type {
  Classification,
  LookupResult,
  RegistrationDraft,
} from './registration-draft'

const keptDraft = 'draft:register'

/**
 * Registering a book: an ISBN and a price code read in any order, the
 * catalog's data filled in, and the form saved. A form left half filled
 * (for another page, say) is there on return.
 */
export function useBookRegistration(focusScanner: () => void) {
  const cache = useLibraryCache()
  const [draft, setDraft] = useState<RegistrationDraft>(emptyDraft)
  const [showForm, setShowForm] = useState(false)
  const [showDetails, setShowDetails] = useState(false)
  const [seriesSource, setSeriesSource] = useState<'catalog' | null>(null)
  const [authorsFromSeries, setAuthorsFromSeries] = useState(false)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string>()
  const [notice, setNotice] = useState<string>()
  const restored = useRef(false)
  // The authors before series authors replaced them, restored when the series changes.
  const authorsBeforeSeries = useRef<Contributor[]>([])
  // Refs answer synchronously while a barcode reader types faster than React
  // re-renders.
  const lookingUp = useRef(false)
  const classification = useRef<Classification | null>(null)
  const genreChosen = useRef(false)
  const draftRef = useRef(draft)
  draftRef.current = draft

  useEffect(() => {
    if (restored.current) return
    restored.current = true
    const saved = readStored<{
      draft: RegistrationDraft
      showDetails: boolean
    }>('session', keptDraft)
    if (!saved) return
    setDraft({ ...emptyDraft, ...saved.draft })
    setShowDetails(saved.showDetails)
    setShowForm(true)
    setNotice('登録途中の内容を戻しました。不要なら「キャンセル」で消せます。')
  }, [])
  useEffect(() => {
    if (showForm && restored.current)
      writeStored('session', keptDraft, { draft, showDetails })
  }, [draft, showDetails, showForm])

  function update<TKey extends keyof RegistrationDraft>(
    key: TKey,
    value: RegistrationDraft[TKey],
  ) {
    setDraft((current) => ({ ...current, [key]: value }))
  }

  /** Forgets what the last book's lookup said about series and genre. */
  function forgetLookup() {
    setAuthorsFromSeries(false)
    authorsBeforeSeries.current = []
    classification.current = null
    genreChosen.current = false
  }

  /** Copy authors and roles from the latest volume of the chosen series. */
  async function applySeriesAuthors() {
    setError(undefined)
    const series = draft.seriesName.trim()
    const isbn = draft.isbn
    try {
      const params = new URLSearchParams({ name: series })
      const response = await booksFetch(`/series/authors?${params}`, {
        credentials: 'include',
      })
      if (!response.ok) throw new Error()
      const authors = (await response.json()) as Contributor[]
      // The form may have moved on while this was loading.
      const current = draftRef.current
      if (current.seriesName.trim() !== series || current.isbn !== isbn) return
      if (authors.length === 0) {
        setNotice('このシリーズには著者が登録された巻がありません。')
        return
      }
      authorsBeforeSeries.current = current.authors
      update('authors', authors)
      setAuthorsFromSeries(true)
    } catch {
      setError('前の巻の著者を取得できませんでした。')
    }
  }

  /** A series typed: authors inherited from another series no longer apply. */
  function changeSeries(seriesName: string) {
    update('seriesName', seriesName)
    if (authorsFromSeries) {
      setAuthorsFromSeries(false)
      update('authors', authorsBeforeSeries.current)
    }
  }

  /** Genres chosen by hand, which a later price code no longer changes. */
  function chooseGenres(genres: BookGenre[]) {
    genreChosen.current = true
    update('genres', genres)
  }

  /**
   * Genre from the lookup clues plus the price code's C-code, as the list
   * to preselect, or null when the clues do not decide.
   */
  function suggestedGenres(priceCode: string): BookGenre[] | null {
    if (!classification.current) return null
    const cCode = looksLikePriceCode(priceCode)
      ? priceCode.slice(3, 7)
      : classification.current.cCode
    const genre = inferGenre({ ...classification.current, cCode })
    return genre ? [genre] : null
  }

  function updatePriceCode(priceCode: string) {
    setDraft((current) => {
      const previousDefault = priceFromCode(current.priceCode)
      return {
        ...current,
        priceCode,
        purchasePrice:
          !current.purchasePrice || current.purchasePrice === previousDefault
            ? priceFromCode(priceCode)
            : current.purchasePrice,
        // A late price barcode can refine the genre unless the user chose one.
        genres: genreChosen.current
          ? current.genres
          : (suggestedGenres(priceCode) ?? current.genres),
      }
    })
  }

  /** A code read by a barcode reader or typed: an ISBN or a price code. */
  function submitCode(value: string) {
    const code = value.replace(/\D/g, '')
    if (!code) return
    if (looksLikePriceCode(code)) {
      updatePriceCode(code)
      setError(undefined)
      setNotice(
        lookingUp.current || showForm
          ? '価格コードを読み取りました。'
          : '価格コードを読み取りました。続けてISBNを読み取ってください。',
      )
      return
    }
    if (lookingUp.current) {
      setNotice(
        '検索中です。終わるまでISBNは受け付けません（価格コードは読み取れます）。',
      )
      return
    }
    void lookup(code)
  }

  async function lookup(
    value: string,
    scanned: string = draftRef.current.priceCode,
  ) {
    lookingUp.current = true
    setLoading(true)
    setError(undefined)
    setNotice(undefined)
    forgetLookup()
    // A price code scanned before the ISBN belongs to this book.
    const priceCode = looksLikePriceCode(scanned) ? scanned : ''
    try {
      const params = new URLSearchParams({ isbn: value })
      // The C-code in the price barcode tells comics, bunko, and shinsho apart.
      if (priceCode) params.set('priceCode', priceCode)
      const response = await booksFetch(`/lookup?${params}`, {
        credentials: 'include',
      })
      if (response.status === 404) {
        setSeriesSource(null)
        setShowForm(true)
        setShowDetails(true)
        // Keep a price code scanned while the lookup was running.
        setDraft((current) => draftForUnknown(value, current))
        setNotice('書誌情報が見つかりませんでした。内容を手入力できます。')
        return
      }
      if (!response.ok) throw new Error(messageFromResponse(response.status))
      const found = (await response.json()) as LookupResult
      classification.current = found.classification
      setSeriesSource(found.seriesSuggestedBy)
      setAuthorsFromSeries(!!found.authorsFromSeries)
      authorsBeforeSeries.current = found.catalogAuthors ?? found.authors
      // Computed from the lookup itself: state updaters run later.
      const missing = missingFields({
        authors: found.authors,
        publisher: found.publisher ?? '',
        publishedDate: found.publishedDate ?? '',
        coverImageUrl: found.coverImageUrl ?? '',
      })
      setDraft((current) =>
        draftFromLookup(found, current, suggestedGenres(current.priceCode)),
      )
      setShowForm(true)
      // The cover alone is not worth opening the details for.
      setShowDetails(missing.some((field) => field !== '表紙'))
      setNotice(
        missing.length > 0
          ? `書誌情報を取得しました。見つからなかった項目：${missing.join('、')}。必要なら「詳細」から入力してください。`
          : '書誌情報を取得しました。内容を確認して登録してください。',
      )
    } catch (cause) {
      setError(errorText(cause, '検索に失敗しました。'))
    } finally {
      lookingUp.current = false
      setLoading(false)
      focusScanner()
    }
  }

  async function save() {
    setSaving(true)
    setError(undefined)
    setNotice(undefined)
    try {
      const response = await booksFetch('', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(registrationRequest(draft)),
      })
      if (!response.ok) throw new Error(messageFromResponse(response.status))
      // Books are usually shelved together, so the location carries over.
      setDraft({ ...emptyDraft, locationName: draft.locationName })
      forgetLookup()
      setShowForm(false)
      setShowDetails(false)
      writeStored('session', keptDraft, undefined)
      setNotice('蔵書に登録しました。')
      focusScanner()
      // Keep the list (its sort, filters, and scroll) on screen while the new
      // book loads; the load then shares this read.
      void cache.refresh()
      await cache.load()
    } catch (cause) {
      setError(errorText(cause, '登録に失敗しました。'))
    } finally {
      setSaving(false)
    }
  }

  function cancel() {
    setShowForm(false)
    writeStored('session', keptDraft, undefined)
  }

  return {
    draft,
    showForm,
    showDetails,
    seriesSource,
    authorsFromSeries,
    loading,
    saving,
    error,
    notice,
    setError,
    setDraft,
    setShowDetails,
    update,
    applySeriesAuthors,
    changeSeries,
    chooseGenres,
    updatePriceCode,
    submitCode,
    lookup,
    save,
    cancel,
  }
}
