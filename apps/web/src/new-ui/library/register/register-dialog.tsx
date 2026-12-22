import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { BookOpen, Camera, Search } from 'lucide-react'

import { useBookRegistration } from '#/components/book-registration/use-book-registration'
import { priceFromCode } from '#/components/book-registration/registration-draft'
import { bookSuggestions } from '#/lib/book-list/book-suggestions'
import { bookLanguages, languageLabels } from '#/lib/books/book-language'
import { cn } from '#/lib/utils'
import {
  bookGenreLabels,
  bookGenres,
  readingStatusLabels,
  readingStatuses,
} from '../../../../../shared/book-classification'
import {
  amazonSearchUrl,
  normalizeAmazonProductUrl,
} from '../../../../../shared/amazon-url'
import { looksLikePriceCode } from '../../../../../shared/price-code'
import { newButtonLook } from '../../new-button-look'
import { NewChoice } from '../../new-choice'
import { NewDialog } from '../../new-dialog'
import { NewCheckGroup } from '../library-checks'
import { useLibraryBooks } from '../library-covers'
import {
  AuthorRows,
  IsbnCamera,
  RegisterField,
  registerField,
  TagRows,
} from './register-parts'

import { textOf } from '#/lib/text/text'
import newLibraryRegisterText from '#/text/new-library-register.gen'

const say = textOf(newLibraryRegisterText)

type Registration = ReturnType<typeof useBookRegistration>

/**
 * 本を登録, as a window over the library: the box a barcode reader types
 * into (or the camera), then the form the catalog fills, saved by
 * 蔵書に登録. After saving, the window stays for the next book; closing it
 * keeps a half-filled form for its next opening, and キャンセル empties it.
 */
export function RegisterDialog({ onClose }: { onClose: () => void }) {
  const { books } = useLibraryBooks()
  const suggestions = useMemo(() => bookSuggestions(books ?? []), [books])
  const codeRef = useRef<HTMLInputElement>(null)
  const formId = useId()
  const [camera, setCamera] = useState(false)
  const registration = useBookRegistration(() =>
    requestAnimationFrame(() => codeRef.current?.focus()),
  )
  const { draft, error, notice } = registration
  // Ready for a barcode reader as soon as it opens.
  useEffect(() => {
    const timer = setTimeout(() => codeRef.current?.focus(), 0)
    return () => clearTimeout(timer)
  }, [])
  return (
    <NewDialog
      title={say('title')}
      description={say('description')}
      closable={!registration.saving}
      onClose={onClose}
      footer={
        registration.showForm && (
          <>
            <button
              type="button"
              disabled={registration.saving}
              className={newButtonLook('secondary', 'h-9 px-4 text-n-sm')}
              onClick={registration.cancel}
            >
              {say('cancel')}
            </button>
            <button
              type="submit"
              form={formId}
              disabled={
                registration.saving || !draft.isbn.trim() || !draft.title.trim()
              }
              className={newButtonLook('primary', 'h-9 px-4 text-n-sm')}
            >
              {registration.saving ? say('saving') : say('save')}
            </button>
          </>
        )
      }
    >
      <CodeEntry
        inputRef={codeRef}
        searching={registration.loading}
        onCode={registration.submitCode}
        onCamera={() => setCamera(true)}
      />
      {/* Always in place, so what follows does not jump as it changes. */}
      <p
        role={error ? 'alert' : 'status'}
        className={cn(
          'mt-2 min-h-5 text-n-sm',
          error ? 'text-n-danger' : 'text-n-muted',
        )}
      >
        {error ?? notice}
      </p>
      {registration.showForm && (
        <RegisterForm
          id={formId}
          registration={registration}
          suggestions={suggestions}
        />
      )}
      {camera && (
        <IsbnCamera
          onClose={() => setCamera(false)}
          onDetected={({ isbn, priceCode }) => {
            setCamera(false)
            if (priceCode) registration.updatePriceCode(priceCode)
            void registration.lookup(isbn, priceCode ?? undefined)
          }}
        />
      )}
    </NewDialog>
  )
}

/**
 * The box a barcode reader types into, apart from the form's ISBN, so a
 * price code read right after an ISBN never joins it; 検索 for a typed
 * code, and the camera.
 */
function CodeEntry({
  inputRef,
  searching,
  onCode,
  onCamera,
}: {
  inputRef: React.RefObject<HTMLInputElement | null>
  searching: boolean
  onCode: (code: string) => void
  onCamera: () => void
}) {
  const [value, setValue] = useState('')
  const submit = (code: string) => {
    // Emptied at once: a reader sends the price code right behind the ISBN.
    setValue('')
    onCode(code)
  }
  return (
    <div>
      <label className="block">
        <span className="mb-1 block text-n-xs font-bold">{say('code')}</span>
        <div className="flex flex-wrap gap-2">
          <input
            ref={inputRef}
            inputMode="numeric"
            autoComplete="off"
            placeholder={say('code-placeholder')}
            className={cn(registerField, 'min-w-0 flex-[1_1_12rem]')}
            value={value}
            onChange={(event) => setValue(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                submit(event.currentTarget.value)
              }
            }}
          />
          <button
            type="button"
            disabled={!value.trim()}
            className={newButtonLook('primary', 'h-10 gap-1.5 px-4 text-n-sm')}
            onClick={() => submit(value)}
          >
            <Search aria-hidden="true" className="size-4" />
            {searching ? say('looking-up') : say('lookup')}
          </button>
          <button
            type="button"
            aria-haspopup="dialog"
            className={newButtonLook(
              'secondary',
              'h-10 gap-1.5 px-4 text-n-sm',
            )}
            onClick={onCamera}
          >
            <Camera aria-hidden="true" className="size-4" />
            {say('camera')}
          </button>
        </div>
      </label>
      <p className="mt-1 text-n-xs text-n-muted">{say('code-note')}</p>
    </div>
  )
}

/** A cover from its address, or the book icon while there is none (or it fails). */
function CoverPreview({ url }: { url: string }) {
  const [failed, setFailed] = useState<string>()
  return (
    <div className="mx-auto flex aspect-[2/3] w-24 shrink-0 items-center justify-center overflow-hidden rounded-sm border border-n-line bg-n-surface sm:mx-0">
      {url && failed !== url ? (
        <img
          src={url}
          alt={say('cover')}
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover"
          onError={() => setFailed(url)}
        />
      ) : (
        <BookOpen aria-hidden="true" className="size-8 text-n-muted" />
      )}
    </div>
  )
}

function RegisterForm({
  id,
  registration,
  suggestions,
}: {
  id: string
  registration: Registration
  suggestions: ReturnType<typeof bookSuggestions>
}) {
  const { draft, update } = registration
  const set = (change: Partial<typeof draft>) =>
    registration.setDraft((current) => ({ ...current, ...change }))
  const seriesListId = useId()
  const locationListId = useId()
  return (
    <form
      id={id}
      className="mt-2 border-t border-n-line pt-4"
      onSubmit={(event) => {
        event.preventDefault()
        void registration.save()
      }}
    >
      <div className="flex flex-col gap-4 sm:flex-row">
        <CoverPreview url={draft.coverImageUrl} />
        <div className="grid min-w-0 flex-1 content-start gap-4">
          <RegisterField label={say('book-title')}>
            <input
              required
              className={registerField}
              value={draft.title}
              onChange={(event) => update('title', event.target.value)}
            />
          </RegisterField>
          <RegisterField
            group
            label={say('authors')}
            hint={
              registration.authorsFromSeries
                ? say('authors-inherited')
                : undefined
            }
          >
            <AuthorRows
              authors={draft.authors}
              suggestions={suggestions.authors}
              onChange={(authors) => update('authors', authors)}
            />
            {!registration.authorsFromSeries &&
              suggestions.series.includes(draft.seriesName.trim()) && (
                <button
                  type="button"
                  className={newButtonLook(
                    'secondary',
                    'mt-2 h-8 px-3 text-n-sm',
                  )}
                  onClick={() => void registration.applySeriesAuthors()}
                >
                  {say('authors-inherit')}
                </button>
              )}
          </RegisterField>
        </div>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <RegisterField optional label={say('series')}>
          <input
            list={seriesListId}
            className={registerField}
            value={draft.seriesName}
            onChange={(event) => registration.changeSeries(event.target.value)}
          />
          <datalist id={seriesListId}>
            {suggestions.series.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
        </RegisterField>
        <RegisterField optional label={say('volume')}>
          <input
            className={registerField}
            placeholder={say('volume-placeholder')}
            value={draft.volumeNumber}
            onChange={(event) => update('volumeNumber', event.target.value)}
          />
        </RegisterField>
        {registration.seriesSource &&
          (draft.seriesName || draft.volumeNumber) && (
            <p className="-mt-2 text-n-xs text-n-muted sm:col-span-2">
              {say('series-source')}
            </p>
          )}
        <RegisterField optional label={say('label')}>
          <input
            className={registerField}
            placeholder={say('label-placeholder')}
            value={draft.label}
            onChange={(event) => set({ label: event.target.value })}
          />
        </RegisterField>
        <RegisterField optional label={say('label-number')}>
          <input
            className={registerField}
            placeholder={say('label-number-placeholder')}
            value={draft.labelNumber}
            onChange={(event) => set({ labelNumber: event.target.value })}
          />
        </RegisterField>
        <RegisterField group wide label={say('status')}>
          <NewChoice
            legend={say('status')}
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
            legend={say('genres')}
            options={bookGenres.map((value) => ({
              value,
              label: bookGenreLabels[value],
            }))}
            selected={draft.genres}
            onChange={(values) =>
              registration.chooseGenres(values as typeof draft.genres)
            }
          />
        </div>
        <RegisterField optional wide label={say('location')}>
          <input
            list={locationListId}
            className={registerField}
            placeholder={say('location-placeholder')}
            value={draft.locationName}
            onChange={(event) => update('locationName', event.target.value)}
          />
          <datalist id={locationListId}>
            {suggestions.locations.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
        </RegisterField>
        <RegisterField
          optional
          wide
          label={say('price-code')}
          hint={
            looksLikePriceCode(draft.priceCode)
              ? say('price-code-read', {
                  code: draft.priceCode.slice(3, 7),
                  kind: draft.priceCode.startsWith('191')
                    ? say('price-code-list')
                    : say('price-code-base'),
                  price: Number(draft.priceCode.slice(7, 12)).toLocaleString(
                    'ja-JP',
                  ),
                })
              : undefined
          }
        >
          <input
            inputMode="numeric"
            maxLength={13}
            className={registerField}
            placeholder={say('price-code-placeholder')}
            value={draft.priceCode}
            onChange={(event) =>
              registration.updatePriceCode(event.target.value)
            }
            onKeyDown={(event) => {
              if (event.key === 'Enter') event.preventDefault()
            }}
          />
        </RegisterField>
        <RegisterField group wide label={say('condition')}>
          <NewChoice
            legend={say('condition')}
            legendHidden
            options={(['unknown', 'new', 'used'] as const).map((value) => ({
              value,
              label: say(`condition.${value}`),
            }))}
            value={draft.acquisitionCondition}
            onChange={(condition) => update('acquisitionCondition', condition)}
          />
        </RegisterField>
        <RegisterField
          group
          optional
          wide
          label={say('price')}
          hint={
            priceFromCode(draft.priceCode) ? say('price-from-code') : undefined
          }
        >
          <div className="flex flex-wrap items-center gap-2">
            <NewChoice
              legend={say('price-kind')}
              legendHidden
              options={(['amount', 'none', 'unknown'] as const).map(
                (value) => ({ value, label: say(`price.${value}`) }),
              )}
              value={draft.priceKind}
              onChange={(priceKind) => set({ priceKind })}
            />
            <label className="inline-flex items-center gap-1.5">
              <input
                type="number"
                min="0"
                inputMode="numeric"
                aria-label={say('price')}
                disabled={draft.priceKind !== 'amount'}
                className={cn(
                  registerField,
                  'w-32 tabular-nums disabled:opacity-50',
                )}
                value={draft.priceKind === 'amount' ? draft.purchasePrice : ''}
                onChange={(event) => set({ purchasePrice: event.target.value })}
              />
              <span aria-hidden="true" className="text-n-sm text-n-muted">
                {say('price-yen')}
              </span>
            </label>
          </div>
        </RegisterField>
        <RegisterField group optional wide label={say('tags')}>
          <TagRows
            tags={draft.tags}
            suggestions={suggestions.tags}
            onChange={(tags) => update('tags', tags)}
          />
        </RegisterField>
      </div>

      <Details registration={registration} />
    </form>
  )
}

/**
 * What a lookup usually fills (and the ISBN): shown when one is missing,
 * or when asked.
 */
function Details({ registration }: { registration: Registration }) {
  const { draft, update } = registration
  const shown = registration.showDetails
  return (
    <section
      aria-label={say('details')}
      className="mt-5 border-t border-n-line pt-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-n-sm font-bold">{say('details')}</h3>
        <NewChoice
          legend={say('details-shown')}
          options={[
            { value: 'hidden', label: say('details-shown.hidden') },
            { value: 'shown', label: say('details-shown.shown') },
          ]}
          value={shown ? 'shown' : 'hidden'}
          onChange={(value) => registration.setShowDetails(value === 'shown')}
        />
      </div>
      <div className={shown ? 'mt-4 grid gap-4 sm:grid-cols-2' : 'hidden'}>
        <RegisterField wide label={say('isbn')}>
          <input
            required
            inputMode="numeric"
            className={registerField}
            value={draft.isbn}
            onChange={(event) => update('isbn', event.target.value)}
          />
        </RegisterField>
        <RegisterField optional wide label={say('subtitle')}>
          <input
            className={registerField}
            value={draft.subtitle}
            onChange={(event) => update('subtitle', event.target.value)}
          />
        </RegisterField>
        <RegisterField group wide label={say('language')}>
          <NewChoice
            legend={say('language')}
            legendHidden
            options={bookLanguages.map((value) => ({
              value,
              label: languageLabels[value],
            }))}
            value={draft.language}
            onChange={(language) => update('language', language)}
          />
        </RegisterField>
        <RegisterField optional label={say('publisher')}>
          <input
            className={registerField}
            value={draft.publisher}
            onChange={(event) => update('publisher', event.target.value)}
          />
        </RegisterField>
        <RegisterField optional label={say('published')}>
          <input
            className={registerField}
            placeholder="2003-06"
            value={draft.publishedDate}
            onChange={(event) => update('publishedDate', event.target.value)}
          />
        </RegisterField>
        <RegisterField optional wide label={say('cover-url')}>
          <input
            type="url"
            className={registerField}
            value={draft.coverImageUrl}
            onChange={(event) => update('coverImageUrl', event.target.value)}
          />
        </RegisterField>
        <RegisterField
          optional
          wide
          label={say('amazon-url')}
          hint={
            <>
              {say('amazon-note')}{' '}
              <a
                href={
                  draft.amazonUrl ||
                  amazonSearchUrl(draft.isbn.replace(/[-\s]/g, ''))
                }
                target="_blank"
                rel="noreferrer"
                className="text-n-accent hover:underline"
              >
                {say('amazon-search')}
              </a>
            </>
          }
        >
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
        <RegisterField optional wide label={say('description-field')}>
          <textarea
            className={cn(registerField, 'h-auto min-h-24 py-2')}
            value={draft.description}
            onChange={(event) => update('description', event.target.value)}
          />
        </RegisterField>
      </div>
    </section>
  )
}
