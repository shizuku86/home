import { useEffect, useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { ChevronRight, Pencil, X } from 'lucide-react'

import { formatAuthors } from '#/components/author-input'
import { BookCover } from '#/components/book-cover'
import { authClient } from '#/lib/auth-client'
import { bookLocations } from '#/lib/book-list/book-places'
import { bookSuggestions } from '#/lib/book-list/book-suggestions'
import type { BookView } from '#/lib/books/book-view'
import { languageLabels } from '#/lib/books/book-language'
import type { ListedBook } from '#/lib/library-cache'
import { useLibraryCache } from '#/lib/library-cache-provider'
import { booksFetch } from '#/lib/library-route'
import { forgetBook } from '#/lib/recent-books'
import { bookGenreLabels } from '../../../../shared/book-classification'
import { encodeBookId } from '../../../../shared/book-url-id'
import { newButtonLook } from '../new-button-look'
import { QuickRating, QuickStatus, QuickTags } from './book-quick'
import { EditDialog } from './edit/edit-dialog'
import { LibraryRegister } from './library-tools'
import { useLibraryBooks } from './library-covers'

import { textOf } from '#/lib/text/text'
import newBookDetailText from '#/text/new-book-detail.gen'
import newLibraryEditText from '#/text/new-library-edit.gen'
import newLibraryText from '#/text/new-library.gen'

const say = textOf(newLibraryText)
const edit = textOf(newLibraryEditText)
const detail = textOf(newBookDetailText)

/**
 * The library's right column: 本を登録 at its top, and under it the book
 * pressed in the middle, its cover large and its details below. Nothing
 * else (no way back, no footer): the rest is kept for the way to other
 * people's shelves.
 */
export function LibraryAside({
  picked,
  onRegister,
  onUnpick,
}: {
  picked: string | undefined
  onRegister: () => void
  onUnpick: () => void
}) {
  const { books } = useLibraryBooks()
  const book = picked ? books?.find((item) => item.id === picked) : undefined
  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto py-3 pr-1">
      <LibraryRegister className="w-full shrink-0" onOpen={onRegister} />
      {book && <BookDetail key={book.id} book={book} onUnpick={onUnpick} />}
    </div>
  )
}

/**
 * The whole book, which the list leaves part of (the subtitle, the
 * synopsis), and what is needed to change it; replaced by each change.
 */
function useFullBook(id: string) {
  const [full, setFull] = useState<BookView>()
  useEffect(() => {
    const controller = new AbortController()
    booksFetch(`/${id}`, {
      credentials: 'include',
      signal: controller.signal,
    })
      .then((response) =>
        response.ok ? (response.json() as Promise<BookView>) : undefined,
      )
      .then((found) => {
        if (!controller.signal.aborted && found) setFull(found)
      })
      // Only extras: the list's own details stay.
      .catch(() => undefined)
    return () => controller.abort()
  }, [id])
  return [full, setFull] as const
}

function BookDetail({
  book: listed,
  onUnpick,
}: {
  book: ListedBook
  onUnpick: () => void
}) {
  const [full, setFull] = useFullBook(listed.id)
  // As last read or saved here: the list catches up behind it.
  const book: ListedBook = full ?? listed
  const cache = useLibraryCache()
  const { books } = useLibraryBooks()
  const suggestions = useMemo(() => bookSuggestions(books ?? []), [books])
  const userId = authClient.useSession().data?.user.id
  const [editing, setEditing] = useState(false)
  // A change shows at once here; the list is read again behind it, staying
  // on screen meanwhile (an emptied list would close this).
  const changed = (updated: BookView) => {
    setFull(updated)
    void cache.refresh().catch(() => undefined)
  }
  const rows: [string, React.ReactNode][] = []
  const add = (label: string, value: React.ReactNode) => {
    if (value) rows.push([label, value])
  }
  add(
    say('detail.series'),
    book.seriesName &&
      (book.volumeNumber
        ? say('detail.series-volume', {
            series: book.seriesName,
            volume: book.volumeNumber,
          })
        : book.seriesName),
  )
  add(
    say('detail.label'),
    book.label &&
      (book.labelNumber
        ? say('detail.label-number', {
            label: book.label,
            number: book.labelNumber,
          })
        : book.label),
  )
  add(say('detail.publisher'), book.publisher)
  add(say('detail.published'), book.publishedDate)
  add(
    say('detail.genres'),
    book.genres?.length
      ? book.genres
          .map((genre) => bookGenreLabels[genre])
          .join(say('detail.join'))
      : null,
  )
  add(say('detail.location'), bookLocations(book).join(say('detail.join')))
  add(
    say('detail.language'),
    book.language !== 'ja' ? languageLabels[book.language] : null,
  )
  add(say('detail.isbn'), book.isbn13)
  add(
    say('detail.added'),
    book.createdAt && new Date(book.createdAt).toLocaleDateString('ja-JP'),
  )
  const authors = formatAuthors(book.authors)
  return (
    <section aria-label={say('detail')} className="border-t border-n-line pt-4">
      <div className="flex justify-end">
        <button
          type="button"
          className="-mt-1 -mr-1 inline-flex h-8 items-center gap-1 rounded-full px-2 text-n-xs text-n-muted hover:bg-n-surface hover:text-n-ink focus-visible:outline-2 focus-visible:outline-n-accent"
          onClick={onUnpick}
        >
          <X aria-hidden="true" className="size-3.5" />
          {say('detail.close')}
        </button>
      </div>
      <div className="mx-auto mt-1 flex aspect-[2/3] w-full max-w-[220px] overflow-hidden rounded-sm border border-n-line bg-n-surface">
        <BookCover book={book} iconClassName="size-10 text-n-muted" />
      </div>
      <h2 className="mt-4 text-n-lg leading-snug font-bold">{book.title}</h2>
      {full?.subtitle && (
        <p className="mt-0.5 text-n-sm text-n-muted">{full.subtitle}</p>
      )}
      {authors && <p className="mt-1 text-n-sm">{authors}</p>}
      <button
        type="button"
        aria-haspopup="dialog"
        disabled={!full}
        className={newButtonLook(
          'secondary',
          'mt-3 h-9 w-full gap-1.5 text-n-sm',
        )}
        onClick={() => setEditing(true)}
      >
        <Pencil aria-hidden="true" className="size-4" />
        {edit('edit')}
      </button>
      <div className="mt-4 grid gap-2">
        <QuickStatus book={full} onChanged={changed} />
        <QuickRating book={full} onChanged={changed} />
        <QuickTags
          book={full}
          suggestions={suggestions.tags}
          onChanged={changed}
        />
      </div>
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-n-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-n-muted">{label}</dt>
            <dd className="min-w-0 [overflow-wrap:anywhere]">{value}</dd>
          </div>
        ))}
      </dl>
      {full?.description && (
        <>
          <h3 className="mt-4 text-n-xs font-bold text-n-muted">
            {say('detail.description')}
          </h3>
          <p className="mt-1 text-n-sm leading-[1.7] whitespace-pre-line">
            {full.description}
          </p>
        </>
      )}
      {/* The rest of the book (the reading note, the copies, who sees
          it) on its own page; kept at the foot of the column while the
          details scroll. */}
      <div className="sticky bottom-0 mt-4 bg-n-bg pt-2 pb-1">
        <Link
          to="/new/library/$bookId"
          params={{ bookId: encodeBookId(book.id) }}
          className={newButtonLook('primary', 'h-10 w-full gap-1 text-n-sm')}
        >
          {detail('open')}
          <ChevronRight aria-hidden="true" className="size-4" />
        </Link>
      </div>
      {editing && full && (
        <EditDialog
          book={full}
          suggestions={suggestions}
          onClose={() => setEditing(false)}
          onSaved={(updated) => {
            changed(updated)
            setEditing(false)
          }}
          onDeleted={() => {
            if (userId) forgetBook(userId, book.id)
            void cache.refresh().catch(() => undefined)
            onUnpick()
          }}
        />
      )}
    </section>
  )
}
