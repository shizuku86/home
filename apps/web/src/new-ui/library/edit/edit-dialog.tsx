import { useId, useState } from 'react'
import { Trash2 } from 'lucide-react'

import { BookRequestError } from '#/components/book-detail/book-request-error'
import { patchBook } from '#/components/book-detail/book-request'
import {
  draftChange,
  sharedPrice,
  toDraft,
} from '#/components/book-detail/draft'
import type { BookDraft } from '#/components/book-detail/types'
import type { bookSuggestions } from '#/lib/book-list/book-suggestions'
import { bookLanguages, languageLabels } from '#/lib/books/book-language'
import type { BookView } from '#/lib/books/book-view'
import { errorText } from '#/lib/error-text'
import { booksFetch } from '#/lib/library-route'
import { useSealedLibrary } from '#/lib/sealed-library/sealed-library-context'
import { ShownToError, narrowFirst } from '#/lib/shown-to'
import { cn } from '#/lib/utils'
import {
  bookGenreLabels,
  bookGenres,
  readingStatusLabels,
  readingStatuses,
} from '../../../../../shared/book-classification'
import { normalizeAmazonProductUrl } from '../../../../../shared/amazon-url'
import { newButtonLook } from '../../new-button-look'
import { NewChoice } from '../../new-choice'
import { NewDialog } from '../../new-dialog'
import { NewCheckGroup } from '../library-checks'
import {
  AuthorRows,
  RegisterField,
  registerField,
  TagRows,
} from '../register/register-parts'

import { textOf } from '#/lib/text/text'
import newLibraryEditText from '#/text/new-library-edit.gen'
import newLibraryRegisterText from '#/text/new-library-register.gen'

const say = textOf(newLibraryEditText)
const field = textOf(newLibraryRegisterText)

type Suggestions = ReturnType<typeof bookSuggestions>

/**
 * 本を編集, as a window over the library: every detail of the book in the
 * register window's boxes, saved by 変更を保存 (nothing changes before);
 * キャンセル, 閉じる, Esc or a click outside leave the book as it was. At
 * its foot, この本を削除, confirmed in a window of its own.
 */
export function EditDialog({
  book,
  suggestions,
  onClose,
  onSaved,
  onDeleted,
}: {
  book: BookView
  suggestions: Suggestions
  onClose: () => void
  onSaved: (book: BookView) => void
  onDeleted: () => void
}) {
  const formId = useId()
  const [draft, setDraft] = useState(() => toDraft(book))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string>()
  const [deleting, setDeleting] = useState(false)
  const update = <TKey extends keyof BookDraft>(
    key: TKey,
    value: BookDraft[TKey],
  ) => setDraft((current) => ({ ...current, [key]: value }))

  const save = async () => {
    setSaving(true)
    setError(undefined)
    try {
      onSaved(await patchBook(book.id, draftChange(book, draft)))
    } catch (cause) {
      const status = cause instanceof BookRequestError ? cause.status : 0
      setError(
        status === 409
          ? say('failed.isbn-taken')
          : status === 400
            ? say('failed.invalid')
            : say('failed'),
      )
      setSaving(false)
    }
  }

  const busy = saving || deleting
  return (
    <NewDialog
      title={say('title')}
      description={say('description')}
      closable={!busy}
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            disabled={busy}
            className={newButtonLook('secondary', 'h-9 px-4 text-n-sm')}
            onClick={onClose}
          >
            {say('cancel')}
          </button>
          <button
            type="submit"
            form={formId}
            disabled={busy || !draft.title.trim()}
            className={newButtonLook('primary', 'h-9 px-4 text-n-sm')}
          >
            {saving ? say('saving') : say('save')}
          </button>
        </>
      }
    >
      <form
        id={formId}
        onSubmit={(event) => {
          event.preventDefault()
          void save()
        }}
      >
        <EditFields
          book={book}
          draft={draft}
          suggestions={suggestions}
          update={update}
          setDraft={setDraft}
        />
      </form>
      {error && (
        <p role="alert" className="mt-4 text-n-sm text-n-danger">
          {error}
        </p>
      )}
      <DeleteBook
        book={book}
        disabled={saving}
        onWorking={setDeleting}
        onDeleted={onDeleted}
      />
    </NewDialog>
  )
}

function EditFields({
  book,
  draft,
  suggestions,
  update,
  setDraft,
}: {
  book: BookView
  draft: BookDraft
  suggestions: Suggestions
  update: <TKey extends keyof BookDraft>(
    key: TKey,
    value: BookDraft[TKey],
  ) => void
  setDraft: React.Dispatch<React.SetStateAction<BookDraft>>
}) {
  const seriesListId = useId()
  const locationListId = useId()
  const copies = book.copies.length
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <RegisterField wide label={field('book-title')}>
        <input
          required
          className={registerField}
          value={draft.title}
          onChange={(event) => update('title', event.target.value)}
        />
      </RegisterField>
      <RegisterField optional wide label={field('subtitle')}>
        <input
          className={registerField}
          value={draft.subtitle}
          onChange={(event) => update('subtitle', event.target.value)}
        />
      </RegisterField>
      <RegisterField group wide label={field('authors')}>
        <AuthorRows
          authors={draft.authors}
          suggestions={suggestions.authors}
          onChange={(authors) => update('authors', authors)}
        />
      </RegisterField>
      <RegisterField optional label={field('series')}>
        <input
          list={seriesListId}
          className={registerField}
          value={draft.seriesName}
          onChange={(event) => update('seriesName', event.target.value)}
        />
        <datalist id={seriesListId}>
          {suggestions.series.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
      </RegisterField>
      <RegisterField optional label={field('volume')}>
        <input
          className={registerField}
          placeholder={field('volume-placeholder')}
          value={draft.volumeNumber}
          onChange={(event) => update('volumeNumber', event.target.value)}
        />
      </RegisterField>
      <RegisterField optional label={field('label')}>
        <input
          className={registerField}
          placeholder={field('label-placeholder')}
          value={draft.label}
          onChange={(event) => update('label', event.target.value)}
        />
      </RegisterField>
      <RegisterField optional label={field('label-number')}>
        <input
          className={registerField}
          placeholder={field('label-number-placeholder')}
          value={draft.labelNumber}
          onChange={(event) => update('labelNumber', event.target.value)}
        />
      </RegisterField>
      <RegisterField group wide label={field('status')}>
        <NewChoice
          legend={field('status')}
          legendHidden
          options={readingStatuses.map((value) => ({
            value,
            label: readingStatusLabels[value],
          }))}
          value={draft.readingStatus}
          onChange={(status) => update('readingStatus', status)}
        />
      </RegisterField>
      <div className="sm:col-span-2 [&>fieldset]:border-0 [&>fieldset]:py-0">
        <NewCheckGroup
          legend={field('genres')}
          options={bookGenres.map((value) => ({
            value,
            label: bookGenreLabels[value],
          }))}
          selected={draft.genres}
          onChange={(values) => update('genres', values as BookDraft['genres'])}
        />
      </div>
      <RegisterField optional wide label={field('location')}>
        <input
          list={locationListId}
          className={registerField}
          placeholder={field('location-placeholder')}
          value={draft.locationName}
          onChange={(event) => update('locationName', event.target.value)}
        />
        <datalist id={locationListId}>
          {suggestions.locations.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
      </RegisterField>
      <RegisterField group optional wide label={field('tags')}>
        <TagRows
          tags={draft.tags}
          suggestions={suggestions.tags}
          onChange={(tags) => update('tags', tags)}
        />
      </RegisterField>
      <RegisterField
        group
        optional
        wide
        label={field('price')}
        hint={
          copies > 1 ? (
            <>
              {say('price-shared', { count: copies })}
              {sharedPrice(book) === undefined && say('price-differs')}
            </>
          ) : undefined
        }
      >
        <div className="flex flex-wrap items-center gap-2">
          <NewChoice
            legend={field('price-kind')}
            legendHidden
            options={(['amount', 'none', 'unknown'] as const).map((value) => ({
              value,
              label: field(`price.${value}`),
            }))}
            value={draft.price.kind}
            onChange={(kind) =>
              setDraft((current) => ({
                ...current,
                price: { ...current.price, kind },
                priceTouched: true,
              }))
            }
          />
          <label className="inline-flex items-center gap-1.5">
            <input
              type="number"
              min="0"
              inputMode="numeric"
              aria-label={field('price')}
              disabled={draft.price.kind !== 'amount'}
              className={cn(
                registerField,
                'w-32 tabular-nums disabled:opacity-50',
              )}
              value={draft.price.kind === 'amount' ? draft.price.text : ''}
              onChange={(event) =>
                setDraft((current) => ({
                  ...current,
                  price: { kind: 'amount', text: event.target.value },
                  priceTouched: true,
                }))
              }
            />
            <span aria-hidden="true" className="text-n-sm text-n-muted">
              {field('price-yen')}
            </span>
          </label>
        </div>
      </RegisterField>
      {/* A magazine has its 雑誌コード, never an ISBN or a price code. */}
      {!book.magazine && (
        <>
          <RegisterField label={field('isbn')}>
            <input
              inputMode="numeric"
              className={registerField}
              value={draft.isbn}
              onChange={(event) => update('isbn', event.target.value)}
            />
          </RegisterField>
          <RegisterField optional label={field('price-code')}>
            <input
              inputMode="numeric"
              maxLength={13}
              className={registerField}
              placeholder={field('price-code-placeholder')}
              value={draft.priceCode}
              onChange={(event) => update('priceCode', event.target.value)}
            />
          </RegisterField>
        </>
      )}
      <RegisterField group wide label={field('language')}>
        <NewChoice
          legend={field('language')}
          legendHidden
          options={bookLanguages.map((value) => ({
            value,
            label: languageLabels[value],
          }))}
          value={draft.language}
          onChange={(language) => update('language', language)}
        />
      </RegisterField>
      <RegisterField optional label={field('publisher')}>
        <input
          className={registerField}
          value={draft.publisher}
          onChange={(event) => update('publisher', event.target.value)}
        />
      </RegisterField>
      <RegisterField optional label={field('published')}>
        <input
          className={registerField}
          placeholder="2003-06"
          value={draft.publishedDate}
          onChange={(event) => update('publishedDate', event.target.value)}
        />
      </RegisterField>
      <RegisterField optional wide label={field('cover-url')}>
        <input
          type="url"
          className={registerField}
          value={draft.coverImageUrl}
          onChange={(event) => update('coverImageUrl', event.target.value)}
        />
      </RegisterField>
      <RegisterField optional wide label={field('amazon-url')}>
        <input
          type="url"
          className={registerField}
          placeholder="https://www.amazon.co.jp/dp/..."
          value={draft.amazonProductUrl}
          onBlur={(event) =>
            update(
              'amazonProductUrl',
              normalizeAmazonProductUrl(event.target.value),
            )
          }
          onChange={(event) => update('amazonProductUrl', event.target.value)}
        />
      </RegisterField>
      <RegisterField optional wide label={say('amazon-search-url')}>
        <input
          type="url"
          className={registerField}
          value={draft.amazonUrl}
          onChange={(event) => update('amazonUrl', event.target.value)}
        />
      </RegisterField>
      <RegisterField optional wide label={field('description-field')}>
        <textarea
          className={cn(registerField, 'h-auto min-h-24 py-2')}
          value={draft.description}
          onChange={(event) => update('description', event.target.value)}
        />
      </RegisterField>
    </div>
  )
}

/**
 * この本を削除, and the window that asks first. A book someone sees goes
 * off every shelf (the public copies too) before it is deleted; while it
 * is being deleted, neither window closes.
 */
function DeleteBook({
  book,
  disabled,
  onWorking,
  onDeleted,
}: {
  book: BookView
  disabled: boolean
  onWorking: (working: boolean) => void
  onDeleted: () => void
}) {
  const { syncShelf } = useSealedLibrary()
  const [asking, setAsking] = useState(false)
  const [working, setWorking] = useState(false)
  const [error, setError] = useState<string>()
  const work = (value: boolean) => {
    setWorking(value)
    onWorking(value)
  }
  const remove = async () => {
    work(true)
    setError(undefined)
    const erase = async () => {
      const response = await booksFetch(`/${book.id}`, {
        method: 'DELETE',
        credentials: 'include',
      })
      if (!response.ok) throw new Error(say('delete.failed'))
    }
    try {
      if (book.visibility === 'public' || book.shownTo.length)
        await narrowFirst({
          books: (books) => books.filter((item) => item.id !== book.id),
          sync: syncShelf,
          save: erase,
        }).catch((cause: unknown) => {
          throw cause instanceof ShownToError && cause.step === 'shelf'
            ? new Error(say('delete.failed-shelf'))
            : new Error(say('delete.failed'))
        })
      else await erase()
      onDeleted()
    } catch (cause) {
      setError(errorText(cause, say('delete.failed')))
      work(false)
    }
  }
  return (
    <div className="mt-6 border-t border-n-line pt-4">
      <button
        type="button"
        aria-haspopup="dialog"
        disabled={disabled || working}
        className={newButtonLook(
          'secondary',
          'h-9 gap-1.5 px-4 text-n-sm text-n-danger',
        )}
        onClick={() => {
          setError(undefined)
          setAsking(true)
        }}
      >
        <Trash2 aria-hidden="true" className="size-4" />
        {say('delete')}
      </button>
      {asking && (
        <NewDialog
          title={say('delete.title')}
          closable={!working}
          onClose={() => setAsking(false)}
          footer={
            <>
              <button
                type="button"
                disabled={working}
                className={newButtonLook('secondary', 'h-9 px-4 text-n-sm')}
                onClick={() => setAsking(false)}
              >
                {say('cancel')}
              </button>
              <button
                type="button"
                disabled={working}
                className={newButtonLook(
                  'primary',
                  'h-9 gap-1.5 bg-n-danger px-4 text-n-sm',
                )}
                onClick={() => void remove()}
              >
                <Trash2 aria-hidden="true" className="size-4" />
                {working ? say('delete.working') : say('delete.confirm')}
              </button>
            </>
          }
        >
          <p className="text-n-sm">
            {say('delete.body', { title: book.title })}
          </p>
          {error && (
            <p role="alert" className="mt-3 text-n-sm text-n-danger">
              {error}
            </p>
          )}
        </NewDialog>
      )}
    </div>
  )
}
