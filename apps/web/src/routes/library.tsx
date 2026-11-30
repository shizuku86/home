import { createFileRoute, Link } from '@tanstack/react-router'
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import {
  BellRing,
  BookOpen,
  Camera,
  ExternalLink,
  LibraryBig,
  Plus,
  Search,
  Sparkles,
} from 'lucide-react'

import { normalizeAmazonProductUrl } from '../../../shared/amazon-product-url'
import {
  amazonProductUrlFromIsbn,
  amazonSearchUrl,
} from '../../../shared/book-metadata'
import type { Contributor } from '../../../shared/book-metadata'
import {
  bookGenres,
  inferGenre,
  readingStatuses,
} from '../../../shared/book-classification'
import { looksLikePriceCode } from '../../../shared/price-code'
import type {
  BookGenre,
  GenreClues,
  ReadingStatus,
} from '../../../shared/book-classification'

import { Loading, PageLoading } from '#/components/loading'
import { BackLink } from '#/components/back-link'
import { AuthorInput, authorsForRequest } from '#/components/author-input'
import {
  GenrePicker,
  ReadingStatusPicker,
} from '#/components/book-classification-inputs'
import { inputClassName } from '#/components/auth-card'
import { CoverImage } from '#/components/cover-image'
import { Field } from '#/components/form-field'
import { PriceInput, priceValue } from '#/components/price-input'
import type { PriceDraft } from '#/components/price-input'
import { IsbnScanner } from '#/components/isbn-scanner'
import { TagInput } from '#/components/tag-input'
import { Button } from '#/components/ui/button'
import { SegmentedControl } from '#/components/ui/segmented-control'
import { apiOrigin, authClient } from '#/lib/auth-client'
import { BookList } from '#/components/book-list'
import { useSessionSettled } from '#/lib/session-check'
import { readStored, writeStored } from '#/lib/stored'
import { bookSuggestions, parseBookListView } from '#/lib/book-list'
import {
  isDefaultView,
  recallListView,
  rememberListView,
} from '#/lib/library-view-memory'
import type { BookListView } from '#/lib/book-list'
import { useLibraryCache } from '#/lib/library-cache-provider'

interface BookDraft {
  isbn: string
  priceCode: string
  seriesName: string
  volumeNumber: string
  label: string
  labelNumber: string
  language: 'ja' | 'ko' | 'en' | 'other'
  tags: string[]
  readingStatus: ReadingStatus
  genres: BookGenre[]
  locationName: string
  title: string
  subtitle: string
  publisher: string
  publishedDate: string
  description: string
  coverImageUrl: string
  amazonUrl: string
  amazonProductUrl: string
  authors: Contributor[]
  metadataSource: 'manual' | 'openbd' | 'ndl' | 'google_books'
  metadataSourceId: string
  acquisitionCondition: 'unknown' | 'new' | 'used'
  purchasePrice: string
  /** 価格なし or 価格不明 instead of yen. */
  priceKind: PriceDraft['kind']
}

const emptyDraft: BookDraft = {
  isbn: '',
  priceCode: '',
  seriesName: '',
  volumeNumber: '',
  label: '',
  labelNumber: '',
  language: 'ja',
  tags: [],
  readingStatus: 'unread',
  genres: [],
  locationName: '',
  title: '',
  subtitle: '',
  publisher: '',
  publishedDate: '',
  description: '',
  coverImageUrl: '',
  amazonUrl: '',
  amazonProductUrl: '',
  authors: [],
  metadataSource: 'manual',
  metadataSourceId: '',
  acquisitionCondition: 'new',
  purchasePrice: '',
  priceKind: 'amount',
}

type Classification = Omit<GenreClues, 'cCode'> & { cCode: string | null }

export const Route = createFileRoute('/library')({
  component: Library,
  validateSearch: (search: Record<string, unknown>): BookListView =>
    parseBookListView(search, {
      statuses: readingStatuses,
      genres: bookGenres,
    }),
})

function messageFromResponse(status: number) {
  if (status === 409) return 'このISBNの本はすでに登録されています。'
  if (status === 400) return 'ISBNを確認してください。'
  return '処理に失敗しました。少し待ってからもう一度お試しください。'
}

function priceFromCode(priceCode: string) {
  return looksLikePriceCode(priceCode)
    ? String(Number(priceCode.slice(7, 12)))
    : ''
}

/** Fields worth checking by hand after an automatic lookup. */
function missingFields(draft: BookDraft) {
  return [
    draft.authors.length === 0 && '著者',
    !draft.publisher && '出版社',
    !draft.publishedDate && '出版日',
    !draft.coverImageUrl && '表紙',
  ].filter((field): field is string => !!field)
}

function Library() {
  const barcodeInputRef = useRef<HTMLInputElement>(null)
  const session = authClient.useSession()
  // Until the sign-in check has really run, it is not a signed-out user.
  const settled = useSessionSettled(session)
  const cache = useLibraryCache()
  const view = Route.useSearch()
  const navigate = Route.useNavigate()
  // Coming back from a book (or the 新刊 page) restores the sort and
  // filters the list had, as long as the user has not left the library.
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
    void navigate({
      search: restored,
      hash: window.location.hash.slice(1) || undefined,
      replace: true,
      resetScroll: false,
    })
    // Only on arrival: later changes come from the list itself.
  }, [])
  useEffect(() => {
    if (skipNextSave.current) {
      skipNextSave.current = false
      return
    }
    rememberListView(view)
  }, [view])
  const list = useSyncExternalStore(
    cache.subscribe,
    cache.getSnapshot,
    cache.getSnapshot,
  )
  const books = list.data ?? []
  const [seriesNames, setSeriesNames] = useState<string[]>([])
  const [tagSuggestions, setTagSuggestions] = useState<string[]>([])
  const [authorNames, setAuthorNames] = useState<string[]>([])
  const [locationNames, setLocationNames] = useState<string[]>([])
  const [unreadReleases, setUnreadReleases] = useState(0)
  // The scan field is a buffer for barcode readers, separate from the form's
  // ISBN, so a price code scanned right after an ISBN never joins it.
  const [scanValue, setScanValue] = useState('')
  const [draft, setDraft] = useState<BookDraft>(emptyDraft)
  const [showForm, setShowForm] = useState(false)
  // A form left half filled (for another page, say) is there on return.
  const restored = useRef(false)
  const [showDetails, setShowDetails] = useState(false)
  const [seriesSource, setSeriesSource] = useState<'catalog' | 'ai' | null>(
    null,
  )
  const [authorsFromSeries, setAuthorsFromSeries] = useState(false)
  // The authors before series authors replaced them, restored when the series changes.
  const authorsBeforeSeries = useRef<Contributor[]>([])
  const [showScanner, setShowScanner] = useState(false)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string>()
  const [notice, setNotice] = useState<string>()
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
    const saved = readStored<{ draft: BookDraft; showDetails: boolean }>(
      'session',
      'draft:register',
    )
    if (!saved) return
    setDraft({ ...emptyDraft, ...saved.draft })
    setShowDetails(saved.showDetails)
    setShowForm(true)
    setNotice('登録途中の内容を戻しました。不要なら「キャンセル」で消せます。')
  }, [])
  useEffect(() => {
    if (showForm && restored.current)
      writeStored('session', 'draft:register', { draft, showDetails })
  }, [draft, showDetails, showForm])

  const loadBooks = useCallback(async () => {
    const options = { credentials: 'include' as const }
    // The new-release count is a hint; failing to load it must not block.
    void fetch(`${apiOrigin}/api/v1/releases?status=new`, options)
      .then((response) => (response.ok ? response.json() : null))
      .then((body: { unreadCount?: number } | null) =>
        setUnreadReleases(body?.unreadCount ?? 0),
      )
      .catch(() => setUnreadReleases(0))
    // Suggestions come from the list itself (see below), not more reads.
    await cache.load()
  }, [cache])

  useEffect(() => {
    if (!list.data) return
    const suggestions = bookSuggestions(list.data)
    setSeriesNames(suggestions.series)
    setTagSuggestions(suggestions.tags)
    setLocationNames(suggestions.locations)
    setAuthorNames(suggestions.authors)
  }, [list.data])

  useEffect(() => {
    if (session.data)
      void loadBooks().catch(() => setError('入力候補を取得できませんでした。'))
  }, [loadBooks, session.data])

  function update<TKey extends keyof BookDraft>(
    key: TKey,
    value: BookDraft[TKey],
  ) {
    setDraft((current) => ({ ...current, [key]: value }))
  }

  /** Copy authors and roles from the latest volume of the chosen series. */
  async function applySeriesAuthors() {
    setError(undefined)
    const series = draft.seriesName.trim()
    const isbn = draft.isbn
    try {
      const params = new URLSearchParams({ name: series })
      const response = await fetch(
        `${apiOrigin}/api/v1/books/series/authors?${params}`,
        { credentials: 'include' },
      )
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

  function focusScanner() {
    requestAnimationFrame(() => barcodeInputRef.current?.focus())
  }

  function submitBarcodeInput(value: string) {
    const code = value.replace(/\D/g, '')
    // Clear at once: a reader sends the price code right behind the ISBN.
    setScanValue('')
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
    classification.current = null
    genreChosen.current = false
    setAuthorsFromSeries(false)
    authorsBeforeSeries.current = []
    // A price code scanned before the ISBN belongs to this book.
    const priceCode = looksLikePriceCode(scanned) ? scanned : ''
    try {
      const params = new URLSearchParams({ isbn: value })
      // The C-code in the price barcode tells comics, bunko, and shinsho apart.
      if (priceCode) params.set('priceCode', priceCode)
      const response = await fetch(
        `${apiOrigin}/api/v1/books/lookup?${params}`,
        { credentials: 'include' },
      )
      if (response.status === 404) {
        const isbn13 = value.replace(/[-\s]/g, '')
        setSeriesSource(null)
        setAuthorsFromSeries(false)
        authorsBeforeSeries.current = []
        setShowForm(true)
        setShowDetails(true)
        // Keep a price code scanned while the lookup was running.
        setDraft((current) => ({
          ...emptyDraft,
          isbn: value,
          priceCode: current.priceCode,
          purchasePrice: current.purchasePrice,
          priceKind: current.priceKind,
          locationName: current.locationName,
          acquisitionCondition: current.acquisitionCondition,
          amazonUrl: amazonSearchUrl(isbn13),
          amazonProductUrl: amazonProductUrlFromIsbn(isbn13) ?? '',
        }))
        setNotice('書誌情報が見つかりませんでした。内容を手入力できます。')
        return
      }
      if (!response.ok) throw new Error(messageFromResponse(response.status))
      const found = (await response.json()) as {
        isbn13: string
        title: string
        subtitle: string | null
        publisher: string | null
        publishedDate: string | null
        description: string | null
        coverImageUrl: string | null
        amazonUrl: string
        amazonProductUrl: string | null
        authors: Contributor[]
        metadataSource: 'openbd' | 'ndl' | 'google_books'
        metadataSourceId: string
        seriesName: string | null
        volumeNumber: string | null
        seriesSuggestedBy: 'catalog' | 'ai' | null
        labelName?: string | null
        labelNumber?: string | null
        authorsFromSeries?: boolean
        catalogAuthors?: Contributor[]
        genre: BookGenre | null
        classification: Classification
      }
      classification.current = found.classification
      setSeriesSource(found.seriesSuggestedBy)
      setAuthorsFromSeries(!!found.authorsFromSeries)
      authorsBeforeSeries.current = found.catalogAuthors ?? found.authors
      // Computed from the lookup itself: state updaters run later.
      const missing = missingFields({
        ...emptyDraft,
        authors: found.authors,
        publisher: found.publisher ?? '',
        publishedDate: found.publishedDate ?? '',
        coverImageUrl: found.coverImageUrl ?? '',
      })
      setDraft((current) => {
        const next: BookDraft = {
          ...emptyDraft,
          isbn: found.isbn13,
          seriesName: found.seriesName ?? '',
          volumeNumber: found.volumeNumber ?? '',
          label: found.labelName ?? '',
          labelNumber: found.labelNumber ?? '',
          title: found.title,
          subtitle: found.subtitle ?? '',
          publisher: found.publisher ?? '',
          publishedDate: found.publishedDate ?? '',
          description: found.description ?? '',
          coverImageUrl: found.coverImageUrl ?? '',
          amazonUrl: found.amazonUrl,
          amazonProductUrl: found.amazonProductUrl ?? '',
          authors: found.authors,
          metadataSource: found.metadataSource,
          metadataSourceId: found.metadataSourceId,
          // Values the user (or a scan during the lookup) already set.
          priceCode: current.priceCode,
          purchasePrice:
            current.purchasePrice || priceFromCode(current.priceCode),
          priceKind: current.priceKind,
          locationName: current.locationName,
          acquisitionCondition: current.acquisitionCondition,
          genres:
            suggestedGenres(current.priceCode) ??
            (found.genre ? [found.genre] : []),
        }
        return next
      })
      setShowForm(true)
      // The cover alone is not worth opening the details for.
      setShowDetails(missing.some((field) => field !== '表紙'))
      setNotice(
        missing.length > 0
          ? `書誌情報を取得しました。見つからなかった項目：${missing.join('、')}。必要なら「詳細」から入力してください。`
          : '書誌情報を取得しました。内容を確認して登録してください。',
      )
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '検索に失敗しました。')
    } finally {
      lookingUp.current = false
      setLoading(false)
      focusScanner()
    }
  }

  async function save(event: React.FormEvent) {
    event.preventDefault()
    setSaving(true)
    setError(undefined)
    setNotice(undefined)
    try {
      const response = await fetch(`${apiOrigin}/api/v1/books`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          isbn: draft.isbn,
          priceCode: draft.priceCode || null,
          seriesName: draft.seriesName || null,
          volumeNumber: draft.volumeNumber || null,
          label: draft.label || null,
          labelNumber: draft.labelNumber || null,
          language: draft.language,
          tags: draft.tags,
          readingStatus: draft.readingStatus,
          genres: draft.genres,
          locationName: draft.locationName || null,
          title: draft.title,
          subtitle: draft.subtitle || null,
          publisher: draft.publisher || null,
          publishedDate: draft.publishedDate || null,
          description: draft.description || null,
          coverImageUrl: draft.coverImageUrl || null,
          amazonUrl: draft.amazonUrl || null,
          amazonProductUrl:
            normalizeAmazonProductUrl(draft.amazonProductUrl) || null,
          metadataSource: draft.metadataSource,
          metadataSourceId: draft.metadataSourceId || null,
          authors: authorsForRequest(draft.authors),
          copies: [
            {
              format: 'paper',
              quantity: 1,
              status: 'owned',
              acquisitionCondition: draft.acquisitionCondition,
              purchasePrice: priceValue({
                kind: draft.priceKind,
                text: draft.purchasePrice,
              }),
            },
          ],
        }),
      })
      if (!response.ok) throw new Error(messageFromResponse(response.status))
      // Books are usually shelved together, so the location carries over.
      setDraft({ ...emptyDraft, locationName: draft.locationName })
      setAuthorsFromSeries(false)
      authorsBeforeSeries.current = []
      classification.current = null
      genreChosen.current = false
      setShowForm(false)
      setShowDetails(false)
      writeStored('session', 'draft:register', undefined)
      setNotice('蔵書に登録しました。')
      focusScanner()
      // Keep the list (its sort, filters, and scroll) on screen while the new
      // book loads; loadBooks then shares this read.
      void cache.refresh()
      await loadBooks()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '登録に失敗しました。')
    } finally {
      setSaving(false)
    }
  }

  // The list kept from the last visit shows while the sign-in is checked.
  if (!settled && !list.data) return <PageLoading label="確認中…" />
  if (settled && !session.data)
    return (
      <main className="mx-auto max-w-xl px-6 py-16">
        <h1 className="text-2xl font-semibold">ログインが必要です</h1>
        <Button className="mt-6" asChild>
          <Link to="/login">ログインへ</Link>
        </Button>
      </main>
    )

  return (
    <main className="mx-auto max-w-5xl px-5 py-8 sm:px-6 sm:py-12">
      <BackLink to="/">ホームへ戻る</BackLink>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <LibraryBig className="size-4" /> Library
          </p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">蔵書</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {books.length}冊のタイトルを登録中
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {unreadReleases > 0 && (
            <Button variant="outline" asChild>
              <Link to="/library/releases">
                <BellRing /> 新刊 {unreadReleases}件
              </Link>
            </Button>
          )}
          <Button onClick={() => document.getElementById('isbn')?.focus()}>
            <Plus /> 本を登録
          </Button>
        </div>
      </header>

      <section
        id="book-registration"
        aria-label="本を登録"
        className="mt-8 scroll-mt-6 rounded-2xl border p-4 sm:p-6"
      >
        <label className="text-sm font-medium" htmlFor="isbn">
          ISBN・価格コードを読み取る
        </label>
        <div className="mt-2 flex flex-col gap-2 sm:flex-row">
          <input
            id="isbn"
            ref={barcodeInputRef}
            className={inputClassName}
            inputMode="numeric"
            placeholder="9784101010014"
            value={scanValue}
            onChange={(event) => setScanValue(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                submitBarcodeInput(event.currentTarget.value)
              }
            }}
            autoComplete="off"
          />
          <Button
            onClick={() => submitBarcodeInput(scanValue)}
            disabled={!scanValue.trim()}
          >
            <Search /> {loading ? '検索中…' : '検索'}
          </Button>
          <Button variant="outline" onClick={() => setShowScanner(true)}>
            <Camera /> カメラで読む
          </Button>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          ISBNと価格コードは、この欄で続けて読み取れます（順番は自由）。検索中に読み取った価格コードもそのまま反映します。
        </p>
      </section>

      {error && (
        <p className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="mt-4 rounded-xl border bg-muted/50 p-4 text-sm"
        >
          {notice}
        </p>
      )}

      {showForm && (
        <form className="mt-6 rounded-2xl border p-4 sm:p-6" onSubmit={save}>
          <div className="grid gap-6 md:grid-cols-[140px_1fr]">
            <div className="mx-auto aspect-[2/3] w-28 overflow-hidden rounded-lg bg-muted md:w-full">
              {draft.coverImageUrl ? (
                <CoverImage
                  className="h-full w-full object-cover"
                  sources={[draft.coverImageUrl]}
                  alt="表紙プレビュー"
                />
              ) : (
                <div className="flex h-full items-center justify-center text-muted-foreground">
                  <BookOpen className="size-10" />
                </div>
              )}
            </div>
            <div className="grid content-start gap-4 sm:grid-cols-2">
              <Field label="タイトル" required wide>
                <input
                  className={inputClassName}
                  required
                  value={draft.title}
                  onChange={(event) => update('title', event.target.value)}
                />
              </Field>
              <Field as="div" label="著者" wide>
                <AuthorInput
                  id="book-authors"
                  authors={draft.authors}
                  suggestions={authorNames}
                  onChange={(authors) => update('authors', authors)}
                />
                {authorsFromSeries ? (
                  <p
                    className="mt-1.5 text-xs text-muted-foreground"
                    data-testid="authors-from-series"
                  >
                    同じシリーズの前の巻から、著者と役割を引き継ぎました。
                  </p>
                ) : (
                  seriesNames.includes(draft.seriesName.trim()) && (
                    <Button
                      className="mt-2"
                      size="sm"
                      type="button"
                      variant="outline"
                      onClick={() => void applySeriesAuthors()}
                    >
                      前の巻の著者を使う
                    </Button>
                  )
                )}
              </Field>
              <Field label="シリーズ（任意）">
                <input
                  className={inputClassName}
                  list="book-series-options"
                  placeholder="既存から選択、または新規入力"
                  value={draft.seriesName}
                  onChange={(event) => {
                    update('seriesName', event.target.value)
                    // Authors inherited from another series no longer apply.
                    if (authorsFromSeries) {
                      setAuthorsFromSeries(false)
                      update('authors', authorsBeforeSeries.current)
                    }
                  }}
                />
                <datalist id="book-series-options">
                  {seriesNames.map((name) => (
                    <option key={name} value={name} />
                  ))}
                </datalist>
              </Field>
              <Field label="巻数・巻名（任意）">
                <input
                  className={inputClassName}
                  placeholder="1、上、下 など"
                  value={draft.volumeNumber}
                  onChange={(event) =>
                    update('volumeNumber', event.target.value)
                  }
                />
              </Field>
              <Field label="レーベル（任意）">
                <input
                  className={inputClassName}
                  placeholder="角川文庫、ジャンプコミックス など"
                  value={draft.label}
                  onChange={(event) => update('label', event.target.value)}
                />
              </Field>
              <Field label="レーベル番号（任意）">
                <input
                  className={inputClassName}
                  placeholder="す-12-01、KCA437-1 など"
                  value={draft.labelNumber}
                  onChange={(event) =>
                    update('labelNumber', event.target.value)
                  }
                />
              </Field>
              {seriesSource && (draft.seriesName || draft.volumeNumber) && (
                <p
                  className="-mt-2 flex items-center gap-1 text-xs text-muted-foreground sm:col-span-2"
                  data-testid="series-source-note"
                >
                  {seriesSource === 'ai' && <Sparkles className="size-3.5" />}
                  {seriesSource === 'ai'
                    ? 'シリーズと巻数はAIが書誌データから推定しました。'
                    : 'シリーズと巻数は書誌データから自動で入力しました。'}
                  違っていたら直してください。
                </p>
              )}
              <Field as="div" label="読書状態" wide>
                <ReadingStatusPicker
                  value={draft.readingStatus}
                  onChange={(status) => update('readingStatus', status)}
                />
              </Field>
              <Field as="div" label="ジャンル（複数可）" wide>
                <GenrePicker
                  value={draft.genres}
                  onChange={(genres) => {
                    genreChosen.current = true
                    update('genres', genres)
                  }}
                />
              </Field>
              <Field label="しまっている場所（任意）">
                <input
                  className={inputClassName}
                  list="book-location-options"
                  placeholder="リビングの本棚 など"
                  value={draft.locationName}
                  onChange={(event) =>
                    update('locationName', event.target.value)
                  }
                />
                <datalist id="book-location-options">
                  {locationNames.map((name) => (
                    <option key={name} value={name} />
                  ))}
                </datalist>
              </Field>
              <Field label="価格コード（任意）" wide>
                <input
                  id="price-code"
                  className={inputClassName}
                  inputMode="numeric"
                  maxLength={13}
                  placeholder="191か192から始まる13桁"
                  value={draft.priceCode}
                  onChange={(event) => updatePriceCode(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') event.preventDefault()
                  }}
                />
                {looksLikePriceCode(draft.priceCode) && (
                  <span className="mt-1.5 block text-xs text-muted-foreground">
                    Cコード：{draft.priceCode.slice(3, 7)} ·{' '}
                    {draft.priceCode.startsWith('191')
                      ? '定価（1997年以前のため税込の場合あり）'
                      : '本体価格'}
                    ：
                    {Number(draft.priceCode.slice(7, 12)).toLocaleString(
                      'ja-JP',
                    )}
                    円
                  </span>
                )}
              </Field>
              <Field label="購入時の状態">
                <select
                  className={inputClassName}
                  value={draft.acquisitionCondition}
                  onChange={(event) =>
                    update(
                      'acquisitionCondition',
                      event.target.value as BookDraft['acquisitionCondition'],
                    )
                  }
                >
                  <option value="unknown">未設定</option>
                  <option value="new">新品</option>
                  <option value="used">中古</option>
                </select>
              </Field>
              <Field as="div" label="購入価格（任意）">
                <PriceInput
                  label="購入価格（任意）"
                  value={{ kind: draft.priceKind, text: draft.purchasePrice }}
                  onChange={(price) =>
                    setDraft((current) => ({
                      ...current,
                      purchasePrice: price.text,
                      priceKind: price.kind,
                    }))
                  }
                />
                {priceFromCode(draft.priceCode) && (
                  <span className="mt-1.5 block text-xs text-muted-foreground">
                    価格コードの価格を初期値にしています。中古の場合は実際の購入額へ変更してください。
                  </span>
                )}
              </Field>
              <Field label="タグ（任意・複数可）" wide>
                <TagInput
                  id="book-tags"
                  suggestions={tagSuggestions}
                  tags={draft.tags}
                  onChange={(tags) => update('tags', tags)}
                />
              </Field>
            </div>
          </div>
          <section aria-label="詳細" className="mt-6 rounded-xl border p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-medium">
                詳細（サブタイトル・出版社・表紙・Amazonなど）
              </h3>
              <SegmentedControl
                label="入力欄"
                options={[
                  { value: 'hidden', label: '隠す' },
                  { value: 'shown', label: '表示する' },
                ]}
                value={showDetails ? 'shown' : 'hidden'}
                onChange={(value) => setShowDetails(value === 'shown')}
              />
            </div>
            <div
              className={
                showDetails ? 'mt-4 grid gap-4 sm:grid-cols-2' : 'hidden'
              }
            >
              <Field label="ISBN" required wide>
                <input
                  className={inputClassName}
                  inputMode="numeric"
                  required
                  value={draft.isbn}
                  onChange={(event) => update('isbn', event.target.value)}
                />
              </Field>
              <Field label="サブタイトル" wide>
                <input
                  className={inputClassName}
                  value={draft.subtitle}
                  onChange={(event) => update('subtitle', event.target.value)}
                />
              </Field>
              <Field label="言語">
                <select
                  className={inputClassName}
                  value={draft.language}
                  onChange={(event) =>
                    update(
                      'language',
                      event.target.value as BookDraft['language'],
                    )
                  }
                >
                  <option value="ja">日本語</option>
                  <option value="ko">韓国語</option>
                  <option value="en">英語</option>
                  <option value="other">その他</option>
                </select>
              </Field>
              <Field label="出版社">
                <input
                  className={inputClassName}
                  value={draft.publisher}
                  onChange={(event) => update('publisher', event.target.value)}
                />
              </Field>
              <Field label="出版日">
                <input
                  className={inputClassName}
                  placeholder="2003-06"
                  value={draft.publishedDate}
                  onChange={(event) =>
                    update('publishedDate', event.target.value)
                  }
                />
              </Field>
              <Field label="表紙画像URL" wide>
                <input
                  className={inputClassName}
                  type="url"
                  value={draft.coverImageUrl}
                  onChange={(event) =>
                    update('coverImageUrl', event.target.value)
                  }
                />
              </Field>
              <Field label="Amazon販売ページURL（任意）" wide>
                <input
                  className={inputClassName}
                  type="url"
                  placeholder="https://www.amazon.co.jp/dp/..."
                  value={draft.amazonProductUrl}
                  onBlur={(event) =>
                    update(
                      'amazonProductUrl',
                      normalizeAmazonProductUrl(event.target.value),
                    )
                  }
                  onChange={(event) =>
                    update('amazonProductUrl', event.target.value)
                  }
                />
                <span className="mt-1.5 block text-xs text-muted-foreground">
                  ISBNから販売ページURLを自動で入れています。違う場合は
                  <a
                    className="mx-1 inline-flex items-center gap-1 font-medium underline underline-offset-4"
                    href={
                      draft.amazonUrl ||
                      amazonSearchUrl(draft.isbn.replace(/[-\s]/g, ''))
                    }
                    target="_blank"
                    rel="noreferrer"
                  >
                    Amazonで検索 <ExternalLink className="size-3" />
                  </a>
                  して貼り替えてください。
                </span>
              </Field>
              <Field label="あらすじ" wide>
                <textarea
                  className={`${inputClassName} min-h-24 py-2`}
                  value={draft.description}
                  onChange={(event) =>
                    update('description', event.target.value)
                  }
                />
              </Field>
            </div>
          </section>
          <div className="mt-6 flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setShowForm(false)
                writeStored('session', 'draft:register', undefined)
              }}
            >
              キャンセル
            </Button>
            <Button
              type="submit"
              disabled={saving || !draft.isbn.trim() || !draft.title.trim()}
            >
              {saving ? '登録中…' : '蔵書に登録'}
            </Button>
          </div>
        </form>
      )}

      <section
        id="registered-books"
        aria-labelledby="registered-books-heading"
        className="mt-10 scroll-mt-6"
      >
        <h2 id="registered-books-heading" className="text-lg font-semibold">
          登録済み
        </h2>
        {list.error && (
          <p role="alert" className="mt-4 text-sm">
            {list.error}{' '}
            <Button variant="outline" onClick={() => void cache.load()}>
              再試行
            </Button>
          </p>
        )}
        {!list.data && list.loading ? (
          <Loading className="mt-4" label="蔵書を読み込み中…" />
        ) : !list.data ? null : books.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed p-10 text-center text-sm text-muted-foreground">
            まだ本がありません。ISBNを入力して最初の一冊を登録しましょう。
          </div>
        ) : (
          <BookList
            books={books}
            view={view}
            onViewChange={(next) =>
              void navigate({ search: next, replace: true, resetScroll: false })
            }
          />
        )}
      </section>

      {showScanner && (
        <IsbnScanner
          onClose={() => setShowScanner(false)}
          onDetected={({ isbn, priceCode }) => {
            setShowScanner(false)
            if (priceCode) updatePriceCode(priceCode)
            void lookup(isbn, priceCode ?? undefined)
          }}
        />
      )}
    </main>
  )
}
