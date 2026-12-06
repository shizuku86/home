import { PageLoading } from '#/components/loading'
import type { StoredMagazine } from '#/lib/sealed-books'
import { useLibraryCache } from '#/lib/library-cache-provider'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ExternalLink, MapPin, Pencil, Trash2 } from 'lucide-react'

import { decodeBookId } from '../../../shared/book-url-id'
import { printedMagazineCode } from '../../../shared/magazine-code'

import { normalizeAmazonProductUrl } from '../../../shared/amazon-product-url'
import {
  amazonLinkState,
  amazonProductUrlFromIsbn,
} from '../../../shared/book-metadata'
import type { Contributor } from '../../../shared/book-metadata'

import {
  AuthorInput,
  authorsForRequest,
  formatAuthors,
} from '#/components/author-input'
import { BackLink } from '#/components/back-link'
import { RatingPicker } from '#/components/rating'
import { inputClassName } from '#/components/auth-card'
import { coverSources } from '#/components/book-cover'
import { CoverImage } from '#/components/cover-image'
import { Field } from '#/components/form-field'
import { ReadingNote } from '#/components/reading-note'
import {
  PriceInput,
  emptyPrice,
  formatPrice,
  priceDraft,
  priceValue,
} from '#/components/price-input'
import type {
  PriceDraft,
  PriceStatus,
  PriceValue,
} from '#/components/price-input'
import {
  GenrePicker,
  formatGenres,
  ReadingStatusPicker,
} from '#/components/book-classification-inputs'
import {
  canRate,
  readingStatusLabels,
} from '../../../shared/book-classification'
import type {
  BookGenre,
  ReadingStatus,
} from '../../../shared/book-classification'
import { Button } from '#/components/ui/button'
import { Dialog } from '#/components/ui/dialog'
import { TagInput } from '#/components/tag-input'
import { authClient } from '#/lib/auth-client'
import {
  bookSuggestions,
  isAmazonCover,
  temporaryPlaces,
} from '#/lib/book-list'
import { useSessionSettled } from '#/lib/session-check'
import { forgetBook, readStored, rememberBook, writeStored } from '#/lib/stored'
import {
  booksFetch,
  libraryIsSealed,
  useSealedLibrary,
} from '#/lib/sealed-library'
import { LibraryGate } from '#/components/library-gate'
import { useActingAccount } from '#/lib/acting-account'
import {
  ShownToError,
  changeShownTo,
  changeVisibility,
  narrowFirst,
} from '#/lib/shown-to'

interface BookCopy {
  id: string
  format: 'paper' | 'ebook' | 'audiobook'
  quantity: number
  status: 'owned' | 'loaned' | 'removed'
  acquisitionCondition: 'unknown' | 'new' | 'used'
  purchasePrice: number | null
  priceStatus?: PriceStatus | null
  locationName: string | null
  acquiredDate: string | null
  notes: string | null
}

interface Book {
  id: string
  /** A magazine issue (雑誌); books have none. */
  magazine?: StoredMagazine
  isbn13: string | null
  priceCode: string | null
  cCode: string | null
  listPriceExTax: number | null
  seriesId: string | null
  seriesName: string | null
  volumeNumber: string | null
  label?: string | null
  labelNumber?: string | null
  /** Where the book is for now, such as `鞄の中`. */
  temporaryLocation?: string | null
  temporaryLocationAt?: string | null
  /** Only in the encrypted library (4.9). */
  visibility?: 'public' | 'private'
  /** The added accounts whose followers see it too (encrypted only). */
  shownTo?: string[]
  language: 'ja' | 'ko' | 'en' | 'other'
  tags: string[]
  edition: string | null
  title: string
  subtitle: string | null
  publisher: string | null
  publishedDate: string | null
  description: string | null
  readingNote?: string | null
  coverImageUrl: string | null
  coverApproved?: boolean
  amazonUrl: string | null
  amazonProductUrl: string | null
  metadataSource: 'manual' | 'openbd' | 'ndl' | 'google_books'
  metadataSourceId: string | null
  authors: Contributor[]
  copies: BookCopy[]
  readingStatus?: ReadingStatus
  genres?: BookGenre[]
  rating?: number | null
  locationName?: string | null
}

interface Draft {
  isbn: string
  priceCode: string
  seriesName: string
  volumeNumber: string
  label: string
  labelNumber: string
  language: 'ja' | 'ko' | 'en' | 'other'
  tags: string[]
  title: string
  subtitle: string
  publisher: string
  publishedDate: string
  description: string
  coverImageUrl: string
  amazonUrl: string
  amazonProductUrl: string
  authors: Contributor[]
  readingStatus: ReadingStatus
  genres: BookGenre[]
  locationName: string
  /** For every copy; left empty when the copies differ. */
  price: PriceDraft
  /** Whether the price was edited: only then is it sent. */
  priceTouched: boolean
}

/** The price every copy shares, or undefined when they differ or none exist. */
function sharedPrice(book: Book): PriceValue | undefined {
  const prices = [
    ...new Set(
      book.copies.map((copy) =>
        priceValue(priceDraft(copy.purchasePrice, copy.priceStatus)),
      ),
    ),
  ]
  return prices.length === 1 ? prices[0] : undefined
}

// The trailing underscore keeps this page outside the library list layout.
export const Route = createFileRoute('/library_/$bookId')({
  component: GatedBookDetail,
})

function toDraft(book: Book): Draft {
  return {
    isbn: book.isbn13 ?? '',
    priceCode: book.priceCode ?? '',
    seriesName: book.seriesName ?? '',
    volumeNumber: book.volumeNumber ?? '',
    label: book.label ?? '',
    labelNumber: book.labelNumber ?? '',
    language: book.language,
    tags: book.tags,
    title: book.title,
    subtitle: book.subtitle ?? '',
    publisher: book.publisher ?? '',
    publishedDate: book.publishedDate ?? '',
    description: book.description ?? '',
    coverImageUrl: book.coverImageUrl ?? '',
    amazonUrl: book.amazonUrl ?? '',
    // Older records get the ISBN-derived product page when they are edited.
    amazonProductUrl:
      book.amazonProductUrl ??
      (book.isbn13 ? amazonProductUrlFromIsbn(book.isbn13) : null) ??
      '',
    authors: book.authors,
    readingStatus: book.readingStatus ?? 'unread',
    genres: book.genres ?? [],
    locationName: book.locationName ?? '',
    price: (() => {
      const shared = sharedPrice(book)
      if (shared === undefined) return emptyPrice
      return typeof shared === 'string'
        ? priceDraft(null, shared)
        : priceDraft(shared, null)
    })(),
    priceTouched: false,
  }
}

function formatLabel(format: BookCopy['format']) {
  return { paper: '紙の本', ebook: '電子書籍', audiobook: 'オーディオブック' }[
    format
  ]
}

function statusLabel(status: BookCopy['status']) {
  return { owned: '所持中', loaned: '貸出中', removed: '手放した' }[status]
}

function languageLabel(language: Book['language']) {
  return { ja: '日本語', ko: '韓国語', en: '英語', other: 'その他' }[language]
}

function GatedBookDetail() {
  return (
    <LibraryGate>
      <BookDetail />
    </LibraryGate>
  )
}

function BookDetail() {
  const { syncShelf } = useSealedLibrary()
  const params = Route.useParams()
  const bookId = decodeBookId(params.bookId)
  const navigate = useNavigate()
  const cache = useLibraryCache()
  const session = authClient.useSession()
  const [book, setBook] = useState<Book>()
  const [draft, setDraft] = useState<Draft>()
  const [seriesNames, setSeriesNames] = useState<string[]>([])
  const [tagSuggestions, setTagSuggestions] = useState<string[]>([])
  const [authorNames, setAuthorNames] = useState<string[]>([])
  const [locationNames, setLocationNames] = useState<string[]>([])
  const [editing, setEditing] = useState(false)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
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
  const draftKey = (who: string) => `draft:edit:${who}:${bookId}`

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
      const saved = readStored<Draft>('session', `draft:edit:${who}:${bookId}`)
      if (saved) {
        setDraft({ ...toDraft(found), ...saved })
        setEditing(true)
        setNotice(
          '編集途中の内容を戻しました。不要なら「キャンセル」で消せます。',
        )
      } else setDraft(toDraft(found))
    },
    [bookId],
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
    setSeriesNames([])
    setTagSuggestions([])
    setLocationNames([])
    setAuthorNames([])
    if (!owner) return
    const kept = readStored<Book>('session', `book:${owner}:${bookId}`)
    if (kept) show(kept, owner)
    const suggestions = readStored<{
      series: string[]
      tags: string[]
      locations: string[]
      authors: string[]
    }>('local', `book-suggestions:${owner}`)
    if (suggestions) {
      setSeriesNames(suggestions.series)
      setTagSuggestions(suggestions.tags)
      setLocationNames(suggestions.locations)
      setAuthorNames(suggestions.authors)
    }
  }, [bookId, owner, show, clearShown])
  // Kept only for the user it belongs to (these run after the reset above).
  useEffect(() => {
    if (book && owner && shownFor.current === owner) rememberBook(owner, book)
  }, [book, owner])
  useEffect(() => {
    if (editing && draft && owner && shownFor.current === owner)
      writeStored('session', draftKey(owner), draft)
  }, [bookId, draft, editing, owner])

  // Keyed by the user, not the session object: that one is replaced each
  // time the tab regains focus, which reloaded the whole page. A read
  // started for another user or book is dropped, answer and all.
  useEffect(() => {
    if (!userId || owner !== userId) return
    const controller = new AbortController()
    const json = async <T,>(response: Response | undefined) =>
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
        if (listed) {
          // The list may be from an earlier visit: this book as just read
          // replaces its copy there, so its own names are never missing.
          const suggestions = bookSuggestions(
            found
              ? [found, ...listed.filter((item) => item.id !== found.id)]
              : listed,
          )
          setSeriesNames(suggestions.series)
          setTagSuggestions(suggestions.tags)
          setLocationNames(suggestions.locations)
          setAuthorNames(suggestions.authors)
        }
        const names = series?.map((item) => item.name)
        if (names) setSeriesNames(names)
        if (tags) setTagSuggestions(tags)
        if (locations) setLocationNames(locations)
        if (authors) setAuthorNames(authors)
        if (names && tags && locations && authors && !libraryIsSealed())
          writeStored('local', `book-suggestions:${userId}`, {
            series: names,
            tags,
            locations,
            authors,
          })
        if (response.status === 404) {
          // Deleted elsewhere: the kept copy goes too.
          forgetBook(userId, bookId)
          writeStored('session', draftKey(userId), undefined)
          clearShown()
          throw new Error('本が見つかりません。')
        }
        if (!found) throw new Error('蔵書情報を取得できませんでした。')
        show(found, userId)
      } catch (cause) {
        if (controller.signal.aborted) return
        // A kept copy stays on screen; the error says it may be stale.
        setError(
          cause instanceof Error
            ? cause.message
            : '蔵書情報を取得できませんでした。',
        )
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    })()
    return () => controller.abort()
  }, [bookId, userId, owner, show, clearShown, cache])

  function update<TKey extends keyof Draft>(key: TKey, value: Draft[TKey]) {
    setDraft((current) => (current ? { ...current, [key]: value } : current))
  }

  async function save(event: React.FormEvent) {
    event.preventDefault()
    if (!draft) return
    setSaving(true)
    setError(undefined)
    setNotice(undefined)
    // The price goes only when it was changed, so a new price code can
    // still fill in copies without one.
    const shared = book ? sharedPrice(book) : undefined
    const price = priceValue(draft.price)
    // Once edited, an empty box means 未入力 even when the copies differed.
    const priceChanged =
      draft.priceTouched && (shared === undefined || price !== shared)
    try {
      const response = await booksFetch(`/${bookId}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          isbn: draft.isbn || null,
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
          authors: authorsForRequest(draft.authors),
          ...(priceChanged ? { purchasePrice: price } : {}),
        }),
      })
      if (response.status === 409)
        throw new Error('このISBNの本はすでに登録されています。')
      if (response.status === 400) throw new Error('ISBNを確認してください。')
      if (!response.ok) throw new Error('更新できませんでした。')
      cache.invalidate()
      const updated = (await response.json()) as Book
      setBook(updated)
      setDraft(toDraft(updated))
      setEditing(false)
      if (owner) writeStored('session', draftKey(owner), undefined)
      setNotice('変更を保存しました。')
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : '更新できませんでした。',
      )
    } finally {
      setSaving(false)
    }
  }

  async function remove() {
    setSaving(true)
    setError(undefined)
    const erase = async () => {
      const response = await booksFetch(`/${bookId}`, {
        method: 'DELETE',
        credentials: 'include',
      })
      if (!response.ok) throw new Error('削除できませんでした。')
    }
    try {
      // A book someone sees goes off every shelf (the public copies too)
      // before it is deleted.
      if (book?.visibility === 'public' || book?.shownTo?.length)
        await narrowFirst({
          books: (books) => books.filter((b) => b.id !== bookId),
          sync: syncShelf,
          save: erase,
        }).catch((cause: unknown) => {
          throw cause instanceof ShownToError && cause.step === 'shelf'
            ? new Error(
                'フォロワーの本棚から外せなかったので、削除していません。通信を確かめて、もう一度お試しください。',
              )
            : new Error('削除できませんでした。')
        })
      else await erase()
      cache.invalidate()
      if (owner) forgetBook(owner, bookId)
      await navigate({ to: '/library' })
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : '削除できませんでした。',
      )
      setSaving(false)
    }
  }

  // A book kept from this tab shows while the sign-in is still checked.
  if (!settled && !book) return <PageLoading label="確認中…" />
  if (settled && !session.data)
    return (
      <main className="mx-auto max-w-xl px-6 py-16">
        <h1 className="text-2xl font-semibold">ログインが必要です</h1>
        <Button className="mt-6" asChild>
          <Link to="/login">ログインへ</Link>
        </Button>
      </main>
    )

  if (loading) return <PageLoading />
  if (!book || !draft)
    return (
      <main className="mx-auto max-w-3xl px-6 py-12">
        <p className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error ?? '本が見つかりません。'}
        </p>
        <Button className="mt-6" variant="outline" asChild>
          <Link to="/library">蔵書へ戻る</Link>
        </Button>
      </main>
    )

  return (
    <main className="mx-auto max-w-4xl px-5 py-8 sm:px-6 sm:py-12">
      <BackLink to="/library">蔵書へ戻る</BackLink>

      {error && (
        <p className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </p>
      )}
      {notice && (
        <p className="mt-5 rounded-xl border bg-muted/50 p-4 text-sm">
          {notice}
        </p>
      )}

      {editing ? (
        <form className="mt-6 rounded-2xl border p-4 sm:p-6" onSubmit={save}>
          <h1 className="text-2xl font-semibold">書誌情報を編集</h1>
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            {/* A magazine has its 雑誌コード, never an ISBN or price code. */}
            {!book.magazine && (
              <>
                <Field label="ISBN">
                  <input
                    className={inputClassName}
                    inputMode="numeric"
                    value={draft.isbn}
                    onChange={(event) => update('isbn', event.target.value)}
                  />
                </Field>
                <Field label="価格コード">
                  <input
                    className={inputClassName}
                    inputMode="numeric"
                    maxLength={13}
                    value={draft.priceCode}
                    onChange={(event) =>
                      update('priceCode', event.target.value)
                    }
                  />
                </Field>
              </>
            )}
            <Field as="div" label="購入価格">
              <PriceInput
                label="購入価格"
                value={draft.price}
                onChange={(price) =>
                  setDraft((current) =>
                    current
                      ? { ...current, price, priceTouched: true }
                      : current,
                  )
                }
              />
              {book.copies.length > 1 && (
                <span className="mt-1.5 block text-xs text-muted-foreground">
                  {book.copies.length}件の所持情報すべてに設定します。
                  {sharedPrice(book) === undefined &&
                    '今は所持情報ごとに価格が違うため空欄です。触らなければそのまま残り、入力して空にすると未入力に戻します。'}
                </span>
              )}
            </Field>
            <Field label="タイトル" required>
              <input
                className={inputClassName}
                required
                value={draft.title}
                onChange={(event) => update('title', event.target.value)}
              />
            </Field>
            <Field label="サブタイトル" wide>
              <input
                className={inputClassName}
                value={draft.subtitle}
                onChange={(event) => update('subtitle', event.target.value)}
              />
            </Field>
            <Field label={book.magazine ? '誌名' : 'シリーズ（任意）'}>
              <input
                className={inputClassName}
                list="edit-book-series-options"
                value={draft.seriesName}
                onChange={(event) => update('seriesName', event.target.value)}
              />
              <datalist id="edit-book-series-options">
                {seriesNames.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            </Field>
            <Field label={book.magazine ? '号' : '巻数・巻名（任意）'}>
              <input
                className={inputClassName}
                placeholder={
                  book.magazine ? '2026年1月号 など' : '1、上、下 など'
                }
                value={draft.volumeNumber}
                onChange={(event) => update('volumeNumber', event.target.value)}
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
                onChange={(event) => update('labelNumber', event.target.value)}
              />
            </Field>
            <Field label="言語">
              <select
                className={inputClassName}
                value={draft.language}
                onChange={(event) =>
                  update('language', event.target.value as Draft['language'])
                }
              >
                <option value="ja">日本語</option>
                <option value="ko">韓国語</option>
                <option value="en">英語</option>
                <option value="other">その他</option>
              </select>
            </Field>
            <Field as="div" label="読書状態" wide>
              <ReadingStatusPicker
                value={draft.readingStatus}
                onChange={(status) => update('readingStatus', status)}
              />
            </Field>
            <Field as="div" label="ジャンル（複数可）" wide>
              <GenrePicker
                value={draft.genres}
                onChange={(genres) => update('genres', genres)}
              />
            </Field>
            <Field label="しまっている場所（任意）">
              <input
                className={inputClassName}
                list="edit-book-location-options"
                placeholder="リビングの本棚 など"
                value={draft.locationName}
                onChange={(event) => update('locationName', event.target.value)}
              />
              <datalist id="edit-book-location-options">
                {locationNames.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            </Field>
            <Field label="タグ（任意・複数可）" wide>
              <TagInput
                id="edit-book-tags"
                suggestions={tagSuggestions}
                tags={draft.tags}
                onChange={(tags) => update('tags', tags)}
              />
            </Field>
            <Field as="div" label="著者" wide>
              <AuthorInput
                id="edit-book-authors"
                authors={draft.authors}
                suggestions={authorNames}
                onChange={(authors) => update('authors', authors)}
              />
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
            <Field label="Amazon検索URL" wide>
              <input
                className={inputClassName}
                type="url"
                value={draft.amazonUrl}
                onChange={(event) => update('amazonUrl', event.target.value)}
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
            </Field>
            <Field label="あらすじ" wide>
              <textarea
                className={`${inputClassName} min-h-32 py-2`}
                value={draft.description}
                onChange={(event) => update('description', event.target.value)}
              />
            </Field>
          </div>
          <div className="mt-6 flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setDraft(toDraft(book))
                setEditing(false)
                if (owner) writeStored('session', draftKey(owner), undefined)
                setError(undefined)
              }}
            >
              キャンセル
            </Button>
            <Button type="submit" disabled={saving || !draft.title.trim()}>
              {saving ? '保存中…' : '変更を保存'}
            </Button>
          </div>
        </form>
      ) : (
        <>
          <section className="mt-6 grid gap-8 md:grid-cols-[200px_1fr]">
            <div className="grid content-start gap-3">
              <div className="aspect-[2/3] overflow-hidden rounded-xl bg-muted">
                <CoverImage
                  className="h-full w-full object-cover"
                  sources={coverSources(book)}
                  alt={`${book.title}の表紙`}
                />
              </div>
              <CoverQualitySection
                book={book}
                onChanged={(updated) => {
                  cache.invalidate()
                  setBook(updated)
                  setDraft(toDraft(updated))
                }}
              />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">
                {book.magazine
                  ? printedMagazineCode(book.magazine)
                  : book.isbn13
                    ? `ISBN ${book.isbn13}`
                    : 'ISBN未登録'}
              </p>
              <h1 className="mt-2 text-3xl font-semibold tracking-tight">
                {book.title}
              </h1>
              {book.subtitle && (
                <p className="mt-2 text-lg text-muted-foreground">
                  {book.subtitle}
                </p>
              )}
              {book.seriesName && (
                <p className="mt-3 text-sm font-medium text-muted-foreground">
                  {book.seriesName}
                  {book.volumeNumber ? ` ${book.volumeNumber}` : ''}
                </p>
              )}
              {(book.label || book.labelNumber) && (
                <p
                  className="mt-1 text-sm text-muted-foreground"
                  data-testid="book-label"
                >
                  {[book.label, book.labelNumber].filter(Boolean).join(' ')}
                </p>
              )}
              <p className="mt-5">
                {formatAuthors(book.authors) || '著者未登録'}
              </p>
              <ReadingStatusSection
                book={book}
                onChanged={(updated) => {
                  cache.invalidate()
                  setBook(updated)
                  setDraft(toDraft(updated))
                }}
              />
              <RatingSection
                book={book}
                onRated={(updated) => {
                  cache.invalidate()
                  setBook(updated)
                  setDraft(toDraft(updated))
                }}
              />
              <TagSection
                book={book}
                suggestions={tagSuggestions}
                onChanged={(updated) => {
                  cache.invalidate()
                  setBook(updated)
                  setDraft(toDraft(updated))
                  setTagSuggestions((current) => [
                    ...new Set([...updated.tags, ...current]),
                  ])
                }}
              />
              <TemporaryPlaceSection
                book={book}
                onChanged={(updated) => {
                  cache.invalidate()
                  setBook(updated)
                  setDraft(toDraft(updated))
                }}
              />
              {book.visibility && (
                <VisibilitySection
                  book={book}
                  onChanged={(updated) => {
                    cache.invalidate()
                    setBook(updated)
                    setDraft(toDraft(updated))
                  }}
                />
              )}
              {book.shownTo && (
                <ShownToSection
                  book={book}
                  onChanged={(updated) => {
                    cache.invalidate()
                    setBook(updated)
                    setDraft(toDraft(updated))
                  }}
                />
              )}
              <dl className="mt-6 grid grid-cols-[6rem_1fr] gap-y-2 text-sm">
                <dt className="text-muted-foreground">ジャンル</dt>
                <dd>{formatGenres(book.genres) || '未設定'}</dd>
                <dt className="text-muted-foreground">しまっている場所</dt>
                <dd>{book.locationName ?? '未登録'}</dd>
                <dt className="text-muted-foreground">出版社</dt>
                <dd>{book.publisher ?? '未登録'}</dd>
                <dt className="text-muted-foreground">出版日</dt>
                <dd>{book.publishedDate ?? '未登録'}</dd>
                <dt className="text-muted-foreground">言語</dt>
                <dd>{languageLabel(book.language)}</dd>
                {book.edition && (
                  <>
                    <dt className="text-muted-foreground">版数</dt>
                    <dd>{book.edition}</dd>
                  </>
                )}
                <dt className="text-muted-foreground">Cコード</dt>
                <dd>{book.cCode ?? '未登録'}</dd>
                <dt className="text-muted-foreground">本体価格</dt>
                <dd>
                  {book.listPriceExTax == null
                    ? '未登録'
                    : `${book.listPriceExTax.toLocaleString('ja-JP')}円（税抜）`}
                </dd>
              </dl>
              {book.description && (
                <section aria-labelledby="summary-heading" className="mt-6">
                  <h2
                    className="text-sm font-medium text-muted-foreground"
                    id="summary-heading"
                  >
                    あらすじ
                  </h2>
                  <p className="mt-1 whitespace-pre-wrap leading-7 text-muted-foreground">
                    {book.description}
                  </p>
                </section>
              )}
              <div className="mt-7 flex flex-wrap gap-2">
                <Button
                  onClick={() => {
                    setEditing(true)
                    setNotice(undefined)
                  }}
                >
                  <Pencil /> 編集
                </Button>
                {(book.amazonProductUrl || book.amazonUrl) && (
                  <Button variant="outline" asChild>
                    <a
                      href={
                        book.amazonProductUrl || book.amazonUrl || undefined
                      }
                      target="_blank"
                      rel="noreferrer"
                    >
                      {book.amazonProductUrl
                        ? 'Amazon販売ページ'
                        : 'Amazonで検索'}{' '}
                      <ExternalLink />
                    </a>
                  </Button>
                )}
              </div>
              <AmazonLinkNote
                book={book}
                onChanged={(updated) => {
                  cache.invalidate()
                  setBook(updated)
                  setDraft(toDraft(updated))
                }}
              />
            </div>
          </section>

          <ReadingNote<Book>
            bookId={book.id}
            key={`${owner ?? ''}:${book.id}`}
            owner={owner ?? ''}
            note={book.readingNote}
            title={book.title}
            onSaved={(updated) => {
              cache.invalidate()
              setBook(updated)
            }}
          />

          <section className="mt-10">
            <h2 className="text-lg font-semibold">所持情報</h2>
            <div className="mt-4 grid gap-3">
              {book.copies.map((copy) => (
                <article className="rounded-xl border p-4" key={copy.id}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-medium">
                      {formatLabel(copy.format)} · {copy.quantity}冊
                    </p>
                    <span className="rounded-full bg-muted px-2.5 py-1 text-xs">
                      {statusLabel(copy.status)}
                    </span>
                  </div>
                  {copy.locationName && (
                    <p className="mt-2 flex items-center gap-1 text-sm text-muted-foreground">
                      <MapPin className="size-4" /> {copy.locationName}
                    </p>
                  )}
                  {copy.acquiredDate && (
                    <p className="mt-2 text-sm text-muted-foreground">
                      入手日：{copy.acquiredDate}
                    </p>
                  )}
                  <div className="mt-2 flex flex-wrap gap-2 text-xs">
                    {copy.acquisitionCondition === 'used' && (
                      <span className="rounded-full bg-amber-100 px-2 py-1 font-medium text-amber-900">
                        中古
                      </span>
                    )}
                    {copy.acquisitionCondition === 'new' && (
                      <span className="rounded-full bg-blue-100 px-2 py-1 font-medium text-blue-900">
                        新品
                      </span>
                    )}
                    <span className="rounded-full bg-muted px-2 py-1">
                      購入価格{' '}
                      {formatPrice(
                        priceValue(
                          priceDraft(copy.purchasePrice, copy.priceStatus),
                        ),
                      )}
                    </span>
                  </div>
                  {copy.notes && <p className="mt-2 text-sm">{copy.notes}</p>}
                </article>
              ))}
            </div>
          </section>

          <section className="mt-12 border-t pt-8">
            <Button
              aria-haspopup="dialog"
              variant="destructive"
              onClick={() => {
                setError(undefined)
                setConfirmingDelete(true)
              }}
            >
              <Trash2 /> この本を削除
            </Button>
            {/* The window covers the page, so the button above cannot be
                pressed twice into a deletion. */}
            <Dialog
              footer={
                <Button
                  variant="destructive"
                  onClick={remove}
                  disabled={saving}
                >
                  <Trash2 /> {saving ? '削除中…' : '削除する'}
                </Button>
              }
              open={confirmingDelete}
              title="この本を削除しますか？"
              onClose={() => {
                if (!saving) setConfirmingDelete(false)
              }}
            >
              <p className="text-sm leading-6">
                「{book.title}
                」の書誌情報と所持情報が削除されます。この操作は元に戻せません。
              </p>
              {error && (
                <p className="mt-3 text-sm text-destructive" role="alert">
                  {error}
                </p>
              )}
            </Dialog>
          </section>
        </>
      )}
    </main>
  )
}

/** Switches 積読 / 読書中 / 読了 / 挫折 at once, without opening the editor. */
function ReadingStatusSection({
  book,
  onChanged,
}: {
  book: Book
  onChanged: (book: Book) => void
}) {
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<string>()
  const current = book.readingStatus ?? 'unread'

  async function change(status: ReadingStatus) {
    if (status === current) return
    setSaving(true)
    setMessage(undefined)
    try {
      const response = await booksFetch(`/${book.id}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ readingStatus: status }),
      })
      if (!response.ok) throw new Error()
      onChanged((await response.json()) as Book)
      setMessage(`「${readingStatusLabels[status]}」にしました。`)
    } catch {
      setMessage('読書状態を変更できませんでした。')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section aria-labelledby="reading-status-heading" className="mt-5">
      <h2
        className="text-sm font-medium text-muted-foreground"
        id="reading-status-heading"
      >
        読書状態
      </h2>
      <div className="mt-1">
        <ReadingStatusPicker
          disabled={saving}
          value={current}
          onChange={(status) => void change(status)}
        />
      </div>
      {message && (
        <p className="mt-1 text-xs text-muted-foreground" role="status">
          {message}
        </p>
      )}
    </section>
  )
}

/**
 * Tags can be added here without opening the editor. Removing one stays in
 * the editor, so a stray tap cannot drop a tag.
 */
const shortDate = new Intl.DateTimeFormat('ja-JP', {
  month: 'numeric',
  day: 'numeric',
})

/**
 * Where the book is for now (鞄の中, 車の中), apart from where it is kept.
 * Recorded and cleared here without opening the editor.
 */
/**
 * Whether the cover is a good one: Amazon's are on their own; any other can
 * be judged good by hand, which holds until the cover changes.
 */
function CoverQualitySection({
  book,
  onChanged,
}: {
  book: Book
  onChanged: (book: Book) => void
}) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string>()
  if (!book.coverImageUrl)
    return (
      <p className="text-xs text-muted-foreground" data-testid="cover-quality">
        書影がありません。編集から表紙画像URLを設定できます。
      </p>
    )
  if (isAmazonCover(book.coverImageUrl))
    return (
      <p className="text-xs text-muted-foreground" data-testid="cover-quality">
        Amazonの書影です。良い書影として扱います。
      </p>
    )

  async function save(coverApproved: boolean) {
    setSaving(true)
    setError(undefined)
    try {
      const response = await booksFetch(`/${book.id}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ coverApproved }),
      })
      if (!response.ok) throw new Error()
      onChanged((await response.json()) as Book)
    } catch {
      setError('書影の判定を保存できませんでした。')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="text-xs" data-testid="cover-quality">
      <label className="inline-flex min-h-9 items-center gap-2 text-sm">
        <input
          checked={!!book.coverApproved}
          className="size-4 accent-primary"
          disabled={saving}
          type="checkbox"
          onChange={(event) => void save(event.target.checked)}
        />
        良い書影
      </label>
      <p className="text-muted-foreground">
        確認して問題のない書影なら、チェックを入れてください。書影を変えると外れます。
      </p>
      {error && (
        <p className="mt-1 text-destructive" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}

/**
 * When the Amazon page is not the ISBN's own (a `B0…` product, most often
 * the Kindle edition), says so and offers the ISBN's page instead.
 */
function AmazonLinkNote({
  book,
  onChanged,
}: {
  book: Book
  onChanged: (book: Book) => void
}) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string>()
  if (amazonLinkState(book.isbn13, book.amazonProductUrl) !== 'other')
    return null
  const isbnPage = book.isbn13 ? amazonProductUrlFromIsbn(book.isbn13) : null

  async function useIsbnPage() {
    setSaving(true)
    setError(undefined)
    try {
      const response = await booksFetch(`/${book.id}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amazonProductUrl: isbnPage }),
      })
      if (!response.ok) throw new Error()
      onChanged((await response.json()) as Book)
    } catch {
      setError('販売ページを変更できませんでした。')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100"
      data-testid="amazon-link-note"
    >
      <p>
        Amazon販売ページが、このISBNの商品ではありません。Kindle版や別の版のページかもしれません。
      </p>
      {isbnPage ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <a
            className="inline-flex items-center gap-1 underline underline-offset-4"
            href={isbnPage}
            rel="noreferrer"
            target="_blank"
          >
            ISBNの販売ページを開く <ExternalLink className="size-3.5" />
          </a>
          <Button
            disabled={saving}
            size="sm"
            variant="outline"
            onClick={() => void useIsbnPage()}
          >
            {saving ? '変更中…' : 'ISBNの販売ページに変える'}
          </Button>
        </div>
      ) : (
        <p className="mt-2 text-xs">
          ISBNが978で始まらないため、ISBNの販売ページは作れません。
        </p>
      )}
      {error && (
        <p className="mt-2 text-destructive" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}

/** Whether followers see this book on the shelf (4.9). */
function VisibilitySection({
  book,
  onChanged,
}: {
  book: Book
  onChanged: (book: Book) => void
}) {
  const { syncShelf } = useSealedLibrary()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string>()
  const isPublic = book.visibility === 'public'

  async function toggle() {
    setSaving(true)
    setError(undefined)
    try {
      // Made private: taken off the shelves first, then saved.
      const saved = await changeVisibility({
        bookId: book.id,
        show: !isPublic,
        sync: syncShelf,
        save: async () => {
          const response = await booksFetch(`/${book.id}`, {
            method: 'PATCH',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              visibility: isPublic ? 'private' : 'public',
            }),
          })
          if (!response.ok) throw new Error()
          return (await response.json()) as Book
        },
      })
      onChanged(saved)
    } catch (cause) {
      setError(
        cause instanceof ShownToError && cause.step === 'shelf'
          ? 'フォロワーの本棚から外せなかったので、非公開にしていません。通信を確かめて、もう一度お試しください。'
          : '公開の設定を保存できませんでした。',
      )
    }
    setSaving(false)
  }

  return (
    <section aria-labelledby="visibility-heading" className="mt-5">
      <h2
        className="text-sm font-medium text-muted-foreground"
        id="visibility-heading"
      >
        公開
      </h2>
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <p className="text-sm" data-testid="visibility">
          {saving && isPublic
            ? '保存しています…'
            : isPublic
              ? '公開中（フォロワーの本棚に表示されます）'
              : '非公開（自分だけ）'}
        </p>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={saving}
          onClick={() => void toggle()}
        >
          {isPublic ? '非公開にする' : '公開する'}
        </Button>
      </div>
      {error && (
        <p role="alert" className="mt-1 text-sm text-destructive">
          {error}
        </p>
      )}
    </section>
  )
}

/**
 * Which added accounts' followers see this book (docs/accounts-design.md
 * A2-4): a checkbox each, shown only when there are added accounts. A
 * book taken off an account leaves its shelf before it is saved.
 */
function ShownToSection({
  book,
  onChanged,
}: {
  book: Book
  onChanged: (book: Book) => void
}) {
  const { syncShelf } = useSealedLibrary()
  const { personas } = useActingAccount()
  const added = personas?.filter((p) => !p.first) ?? []
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string>()
  if (!added.length) return null
  const shownTo = book.shownTo ?? []

  async function change(persona: string, show: boolean) {
    setSaving(true)
    setError(undefined)
    try {
      onChanged(
        await changeShownTo({
          bookId: book.id,
          current: shownTo,
          persona,
          show,
          sync: syncShelf,
          save: async (next) => {
            const response = await booksFetch(`/${book.id}`, {
              method: 'PATCH',
              credentials: 'include',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ shownTo: next }),
            })
            if (!response.ok) throw new Error()
            return (await response.json()) as Book
          },
        }),
      )
    } catch (cause) {
      setError(
        cause instanceof ShownToError && cause.step === 'shelf'
          ? 'このアカウントの本棚から外せませんでした。通信を確かめて、もう一度お試しください。'
          : '設定を保存できませんでした。',
      )
    }
    setSaving(false)
  }

  return (
    <fieldset className="mt-5">
      <legend className="text-sm font-medium text-muted-foreground">
        ほかのアカウントのフォロワーにも見せる
      </legend>
      <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
        {added.map((persona) => (
          <label key={persona.id} className="flex items-center gap-2 text-sm">
            <input
              checked={shownTo.includes(persona.id)}
              className="size-4"
              disabled={saving}
              type="checkbox"
              onChange={(event) =>
                void change(persona.id, event.target.checked)
              }
            />
            {persona.name}
          </label>
        ))}
      </div>
      {error && (
        <p role="alert" className="mt-1 text-sm text-destructive">
          {error}
        </p>
      )}
    </fieldset>
  )
}

function TemporaryPlaceSection({
  book,
  onChanged,
}: {
  book: Book
  onChanged: (book: Book) => void
}) {
  const [place, setPlace] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string>()

  async function save(temporaryLocation: string | null) {
    setSaving(true)
    setError(undefined)
    try {
      const response = await booksFetch(`/${book.id}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ temporaryLocation }),
      })
      if (!response.ok) throw new Error()
      onChanged((await response.json()) as Book)
      setPlace('')
    } catch {
      setError('一時的な場所を保存できませんでした。')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section aria-labelledby="temporary-place-heading" className="mt-5">
      <h2
        className="text-sm font-medium text-muted-foreground"
        id="temporary-place-heading"
      >
        一時的な場所
      </h2>
      {book.temporaryLocation && (
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <p className="text-sm" data-testid="temporary-place">
            いまは
            <span className="font-semibold">{book.temporaryLocation}</span>
            {book.temporaryLocationAt &&
              `（${shortDate.format(new Date(book.temporaryLocationAt))}から）`}
          </p>
          <Button
            disabled={saving}
            size="sm"
            type="button"
            variant="outline"
            onClick={() => void save(null)}
          >
            {book.locationName
              ? `${book.locationName}に戻した`
              : 'いつもの場所に戻した'}
          </Button>
        </div>
      )}
      {/* Also shown while it is out: a book can move from 鞄の中 to 車の中. */}
      <form
        className="mt-2 flex max-w-md gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          if (place.trim() && place.trim() !== book.temporaryLocation)
            void save(place)
        }}
      >
        <input
          aria-label={
            book.temporaryLocation
              ? '別の一時的な場所'
              : '一時的に置いている場所'
          }
          className={inputClassName}
          disabled={saving}
          list="temporary-place-options"
          placeholder={
            book.temporaryLocation ? '移した先' : '鞄の中・車の中など'
          }
          value={place}
          onChange={(event) => setPlace(event.target.value)}
        />
        <datalist id="temporary-place-options">
          {temporaryPlaces
            .filter((name) => name !== book.temporaryLocation)
            .map((name) => (
              <option key={name} value={name} />
            ))}
        </datalist>
        <Button
          disabled={
            saving || !place.trim() || place.trim() === book.temporaryLocation
          }
          type="submit"
          variant={book.temporaryLocation ? 'outline' : 'default'}
        >
          {book.temporaryLocation ? '移した' : '記録'}
        </Button>
      </form>
      {error && (
        <p className="mt-1 text-xs text-destructive" role="alert">
          {error}
        </p>
      )}
    </section>
  )
}

function TagSection({
  book,
  suggestions,
  onChanged,
}: {
  book: Book
  suggestions: string[]
  onChanged: (book: Book) => void
}) {
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<string>()

  async function save(tags: string[]) {
    setSaving(true)
    setMessage(undefined)
    const additions = tags.filter((tag) => !book.tags.includes(tag))
    try {
      // Only the new tags go out, so tags added elsewhere since this page
      // loaded are kept.
      const response = await booksFetch(`/${book.id}/tags`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tags: additions }),
      })
      if (!response.ok) throw new Error()
      const updated = (await response.json()) as Book
      onChanged(updated)
      setMessage(`「${additions.join('」「')}」を追加しました。`)
    } catch {
      setMessage('タグを追加できませんでした。')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section aria-labelledby="tags-heading" className="mt-5">
      <h2
        className="text-sm font-medium text-muted-foreground"
        id="tags-heading"
      >
        タグ
      </h2>
      <div className="mt-1 max-w-md">
        <TagInput
          disabled={saving}
          id="quick-book-tags"
          label="追加するタグ"
          removable={false}
          suggestions={suggestions}
          tags={book.tags}
          onChange={(tags) => void save(tags)}
        />
      </div>
      {message && (
        <p className="mt-1 text-xs text-muted-foreground" role="status">
          {message}
        </p>
      )}
    </section>
  )
}

/**
 * The owner's rating, 1.0 to 5.0. Only books the owner has started (読書中,
 * 読了, 挫折) can be rated. Manga in a series are rated as a whole series by
 * default, since one story spans every volume; other books (shinsho, novels
 * in a label) are rated one by one, with the series as an option.
 */
function RatingSection({
  book,
  onRated,
}: {
  book: Book
  onRated: (book: Book) => void
}) {
  const inSeries = !!book.seriesId
  const [scope, setScope] = useState<'series' | 'book'>(
    inSeries && book.genres?.includes('manga') ? 'series' : 'book',
  )
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<string>()
  const ratable = canRate(book.readingStatus ?? 'unread')
  useEffect(() => setMessage(undefined), [ratable])

  async function rate(rating: number | null) {
    setSaving(true)
    setMessage(undefined)
    try {
      const options = {
        credentials: 'include' as const,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rating }),
      }
      const bookUrl = `/${book.id}`
      let updatedCount: number | undefined
      if (scope === 'series' && book.seriesId) {
        const response = await booksFetch(
          `/series/${encodeURIComponent(book.seriesId)}/rating`,
          { ...options, method: 'PUT' },
        )
        if (!response.ok) throw new Error()
        updatedCount = ((await response.json()) as { updated: number }).updated
      } else {
        const response = await booksFetch(bookUrl, {
          ...options,
          method: 'PATCH',
        })
        if (!response.ok) throw new Error()
      }
      const reloaded = await booksFetch(bookUrl, { credentials: 'include' })
      if (!reloaded.ok) throw new Error()
      onRated((await reloaded.json()) as Book)
      setMessage(
        updatedCount === undefined
          ? rating
            ? '評価を保存しました。'
            : '評価を消しました。'
          : rating
            ? `シリーズの${updatedCount}冊に評価を付けました（積読の巻は除きます）。`
            : `シリーズの${updatedCount}冊の評価を消しました。`,
      )
    } catch {
      setMessage('評価を保存できませんでした。')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section aria-labelledby="rating-heading" className="mt-5">
      <h2
        className="text-sm font-medium text-muted-foreground"
        id="rating-heading"
      >
        私の評価
      </h2>
      {!ratable ? (
        <p className="mt-1 text-sm text-muted-foreground">
          積読の本は評価できません。読書状態を「読書中」「読了」「挫折」にすると評価できます。
        </p>
      ) : (
        <div className="mt-1">
          <RatingPicker disabled={saving} value={book.rating} onChange={rate} />
        </div>
      )}
      {ratable && inSeries && (
        <fieldset className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
          <legend className="sr-only">評価を付ける範囲</legend>
          <label className="inline-flex items-center gap-1.5">
            <input
              checked={scope === 'series'}
              name="rating-scope"
              type="radio"
              onChange={() => setScope('series')}
            />
            シリーズ全体（{book.seriesName}）
          </label>
          <label className="inline-flex items-center gap-1.5">
            <input
              checked={scope === 'book'}
              name="rating-scope"
              type="radio"
              onChange={() => setScope('book')}
            />
            この本だけ
          </label>
        </fieldset>
      )}
      {message && (
        <p className="mt-1 text-xs text-muted-foreground" role="status">
          {message}
        </p>
      )}
    </section>
  )
}
