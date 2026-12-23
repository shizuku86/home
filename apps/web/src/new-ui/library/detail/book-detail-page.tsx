import { Suspense, lazy } from 'react'
import { Download, MapPin } from 'lucide-react'

import { formatAuthors } from '#/components/author-input'
import { BookCover } from '#/components/book-cover'
import { patchBook } from '#/components/book-detail/book-request'
import { formatLabel, statusLabel } from '#/components/book-detail/labels'
import type { Book, BookCopy } from '#/components/book-detail/types'
import { useBookChange } from '#/components/book-detail/use-book-change'
import { useShownBook } from '#/components/book-detail/use-shown-book'
import { formatPrice, priceDraft, priceValue } from '#/components/price-input'
import { noteFileName, readingNoteStatusText } from '#/components/reading-note'
import { useReadingNote } from '#/lib/books/use-reading-note'
import { useSealedLibrary } from '#/lib/sealed-library/sealed-library-context'
import { ShownToError, changeShownTo, changeVisibility } from '#/lib/shown-to'
import { cn } from '#/lib/utils'
import { useNewAccount } from '../../new-account-context'
import { newButtonLook } from '../../new-button-look'
import { NewChoice } from '../../new-choice'

import { textOf } from '#/lib/text/text'
import newBookDetailText from '#/text/new-book-detail.gen'

const say = textOf(newBookDetailText)
const MarkdownEditor = lazy(() => import('#/components/markdown-editor'))

/**
 * A book's page in the new UI (試作), opened by 詳細を開く at the foot of
 * the library's right column: what the column leaves out, the reading
 * note, the copies owned and who sees it. Changing the book itself stays
 * the column's 編集.
 */
export function NewBookDetail({ bookId }: { bookId: string }) {
  const page = useShownBook(bookId)
  const { book, owner } = page
  if (page.loading)
    return (
      <p role="status" className="px-4 py-6 text-n-sm text-n-muted">
        {say('loading')}
      </p>
    )
  if (!book)
    return (
      <p role="alert" className="px-4 py-6 text-n-sm text-n-danger">
        {page.error ?? say('missing')}
      </p>
    )
  const authors = formatAuthors(book.authors)
  return (
    <div>
      <section
        aria-label={book.title}
        className="flex gap-4 border-b border-n-line px-4 py-4"
      >
        <div className="flex aspect-[2/3] w-20 shrink-0 overflow-hidden rounded-sm border border-n-line bg-n-surface">
          <BookCover book={book} iconClassName="size-6 text-n-muted" />
        </div>
        <div className="min-w-0">
          <h2 className="text-n-lg leading-snug font-bold [overflow-wrap:anywhere]">
            {book.title}
          </h2>
          {book.subtitle && (
            <p className="mt-0.5 text-n-sm text-n-muted">{book.subtitle}</p>
          )}
          {authors && <p className="mt-1 text-n-sm">{authors}</p>}
        </div>
      </section>
      <NoteSection
        key={`${owner ?? ''}:${book.id}`}
        book={book}
        owner={owner ?? ''}
        onSaved={page.noted}
      />
      <CopiesSection copies={book.copies} />
      <ShownSection book={book} onChanged={page.changed} />
    </div>
  )
}

function Section({
  title,
  lead,
  end,
  children,
}: {
  title: string
  lead?: string
  end?: React.ReactNode
  children?: React.ReactNode
}) {
  return (
    <section aria-label={title} className="border-b border-n-line px-4 py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-n-lg font-bold">{title}</h3>
        {end}
      </div>
      {lead && <p className="mt-1 text-n-sm text-n-muted">{lead}</p>}
      {children}
    </section>
  )
}

/** 読書メモ: saved by itself a moment after typing stops. */
function NoteSection({
  book,
  owner,
  onSaved,
}: {
  book: Book
  owner: string
  onSaved: (book: Book) => void
}) {
  const note = useReadingNote<Book>({
    owner,
    bookId: book.id,
    note: book.readingNote,
    onSaved,
  })
  const troubled = note.status === 'failed' || note.status === 'conflict'
  return (
    <Section
      title={say('note')}
      lead={say('note.lead')}
      end={
        <div className="flex items-center gap-3">
          <p
            aria-live="polite"
            data-testid="reading-note-status"
            className={cn(
              'text-n-xs',
              troubled ? 'text-n-danger' : 'text-n-muted',
            )}
          >
            {readingNoteStatusText[note.status]}
          </p>
          <button
            type="button"
            disabled={!note.text.trim()}
            className={newButtonLook('secondary', 'h-8 gap-1.5 px-3 text-n-xs')}
            onClick={() => note.download(noteFileName(book.title))}
          >
            <Download aria-hidden="true" className="size-3.5" />
            {say('note.download')}
          </button>
        </div>
      }
    >
      {note.theirs !== undefined && (
        <div
          role="alert"
          className="mt-3 rounded-xl border border-n-line bg-n-surface p-3 text-n-sm"
        >
          <p>{say('note.conflict')}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              className={newButtonLook('primary', 'h-8 px-3 text-n-xs')}
              onClick={note.keepMine}
            >
              {say('note.keep-mine')}
            </button>
            <button
              type="button"
              className={newButtonLook('secondary', 'h-8 px-3 text-n-xs')}
              onClick={note.takeTheirs}
            >
              {say('note.take-theirs')}
            </button>
          </div>
        </div>
      )}
      <Suspense
        fallback={
          <p role="status" className="mt-3 text-n-sm text-n-muted">
            {say('note.preparing')}
          </p>
        }
      >
        <MarkdownEditor
          className="mt-3"
          key={note.editorKey}
          label={say('note')}
          placeholder={say('note.placeholder')}
          value={note.editorValue}
          onChange={note.setText}
        />
      </Suspense>
    </Section>
  )
}

/** 所持情報: each copy owned, as it was registered. */
function CopiesSection({ copies }: { copies: BookCopy[] }) {
  return (
    <Section title={say('copies')} lead={say('copies.lead')}>
      <ul aria-label={say('copies')} className="mt-3 grid gap-2">
        {copies.map((copy) => (
          <li
            key={copy.id}
            className="rounded-xl border border-n-line px-3 py-2.5 text-n-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-bold">
                {say('copies.kind', {
                  format: formatLabel(copy.format),
                  quantity: copy.quantity,
                })}
              </p>
              <span className="rounded-full bg-n-surface px-2 py-0.5 text-n-xs text-n-muted">
                {statusLabel(copy.status)}
              </span>
            </div>
            {copy.locationName && (
              <p className="mt-1 flex items-center gap-1 text-n-muted">
                <MapPin aria-hidden="true" className="size-4" />
                {copy.locationName}
              </p>
            )}
            {copy.acquiredDate && (
              <p className="mt-1 text-n-muted">
                {say('copies.acquired', { date: copy.acquiredDate })}
              </p>
            )}
            <p className="mt-1 flex flex-wrap gap-x-3 text-n-muted">
              {copy.acquisitionCondition === 'used' && (
                <span>{say('copies.used')}</span>
              )}
              {copy.acquisitionCondition === 'new' && (
                <span>{say('copies.new')}</span>
              )}
              <span>
                {say('copies.price', {
                  price: formatPrice(
                    priceValue(
                      priceDraft(copy.purchasePrice, copy.priceStatus),
                    ),
                  ),
                })}
              </span>
            </p>
            {copy.notes && (
              <p className="mt-1 whitespace-pre-line">{copy.notes}</p>
            )}
          </li>
        ))}
      </ul>
    </Section>
  )
}

/**
 * 公開の範囲: whether followers see it on the shelf, chosen between two;
 * and, with added accounts, which of their followers see it too. Taken
 * off a shelf, it leaves the shelf before it is saved.
 */
function ShownSection({
  book,
  onChanged,
}: {
  book: Book
  onChanged: (book: Book) => void
}) {
  const { syncShelf } = useSealedLibrary()
  const { personas } = useNewAccount()
  const added = personas?.filter((p) => !p.first) ?? []
  const { saving, error, run } = useBookChange()
  const failed = (cause: unknown) =>
    cause instanceof ShownToError && cause.step === 'shelf'
      ? say('shown.error-shelf')
      : say('shown.error')

  const show = (shown: 'private' | 'public') => {
    if (shown === book.visibility) return
    void run(
      async () =>
        onChanged(
          await changeVisibility({
            bookId: book.id,
            show: shown === 'public',
            sync: syncShelf,
            save: () => patchBook(book.id, { visibility: shown }),
          }),
        ),
      failed,
    )
  }
  const showTo = (persona: string, shown: boolean) =>
    void run(
      async () =>
        onChanged(
          await changeShownTo({
            bookId: book.id,
            current: book.shownTo,
            persona,
            show: shown,
            sync: syncShelf,
            save: (next) => patchBook(book.id, { shownTo: next }),
          }),
        ),
      failed,
    )

  return (
    <Section title={say('shown')} lead={say('shown.lead')}>
      <NewChoice
        className="mt-3"
        legend={say('shown.choice')}
        legendHidden
        options={[
          { value: 'private', label: say('shown.private') },
          { value: 'public', label: say('shown.public') },
        ]}
        value={book.visibility}
        disabled={saving}
        onChange={show}
      />
      {added.length > 0 && (
        <fieldset className="mt-3">
          <legend className="text-n-xs font-bold text-n-muted">
            {say('shown.accounts')}
          </legend>
          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
            {added.map((persona) => (
              <label
                key={persona.id}
                className="flex items-center gap-2 text-n-sm"
              >
                <input
                  type="checkbox"
                  className="size-4 accent-n-accent"
                  checked={book.shownTo.includes(persona.id)}
                  disabled={saving}
                  onChange={(event) => showTo(persona.id, event.target.checked)}
                />
                {persona.name}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <p
        role={error ? 'alert' : 'status'}
        className={cn(
          'mt-2 min-h-5 text-n-sm',
          error ? 'text-n-danger' : 'text-n-muted',
        )}
      >
        {error ?? (saving ? say('shown.saving') : '')}
      </p>
    </Section>
  )
}
