import { BookOpen } from 'lucide-react'
import { AuthorInput } from '#/components/author-input'
import { inputClassName } from '#/components/auth-card'
import type { BookSuggestions } from '#/components/book-detail/types'
import { AcquisitionConditionSelect } from '#/components/book-fields/acquisition-condition-select'
import { GenresField } from '#/components/book-fields/genres-field'
import { LabelFields } from '#/components/book-fields/label-fields'
import { LocationField } from '#/components/book-fields/location-field'
import { ReadingStatusField } from '#/components/book-fields/reading-status-field'
import { SeriesFields } from '#/components/book-fields/series-fields'
import { TagsField } from '#/components/book-fields/tags-field'
import { CoverImage } from '#/components/cover-image'
import { Field } from '#/components/form-field'
import { PriceInput } from '#/components/price-input'
import { Button } from '#/components/ui/button'
import { looksLikePriceCode } from '../../../../shared/price-code'
import { RegistrationDetails } from './registration-details'
import { priceFromCode } from './registration-draft'
import type { useBookRegistration } from './use-book-registration'

import { textOf } from '#/lib/text/text'
import bookRegistrationText from '#/text/book-registration.gen'

const say = textOf(bookRegistrationText)
/** The form for a new book, filled from the catalog or by hand. */
export function RegistrationForm({
  registration,
  suggestions,
}: {
  registration: ReturnType<typeof useBookRegistration>
  suggestions: BookSuggestions
}) {
  const { draft, update } = registration
  return (
    <form
      className="mt-6 rounded-2xl border p-4 sm:p-6"
      onSubmit={(event) => {
        event.preventDefault()
        void registration.save()
      }}
    >
      <div className="grid gap-6 md:grid-cols-[140px_1fr]">
        <div className="mx-auto aspect-[2/3] w-28 overflow-hidden rounded-lg bg-muted md:w-full">
          {draft.coverImageUrl ? (
            <CoverImage
              className="h-full w-full object-cover"
              sources={[draft.coverImageUrl]}
              alt={say('registration-form.alt')}
            />
          ) : (
            <div className="flex h-full items-center justify-center text-muted-foreground">
              <BookOpen className="size-10" />
            </div>
          )}
        </div>
        <div className="grid content-start gap-4 sm:grid-cols-2">
          <Field label={say('registration-form.label')} required wide>
            <input
              className={inputClassName}
              required
              value={draft.title}
              onChange={(event) => update('title', event.target.value)}
            />
          </Field>
          <Field as="div" label={say('registration-draft.filter')} wide>
            <AuthorInput
              id="book-authors"
              authors={draft.authors}
              suggestions={suggestions.authors}
              onChange={(authors) => update('authors', authors)}
            />
            {registration.authorsFromSeries ? (
              <p
                className="mt-1.5 text-xs text-muted-foreground"
                data-testid="authors-from-series"
              >
                {say('registration-form.p')}
              </p>
            ) : (
              suggestions.series.includes(draft.seriesName.trim()) && (
                <Button
                  className="mt-2"
                  size="sm"
                  type="button"
                  variant="outline"
                  onClick={() => void registration.applySeriesAuthors()}
                >
                  {say('registration-form.button')}
                </Button>
              )
            )}
          </Field>
          <SeriesFields
            seriesName={draft.seriesName}
            volumeNumber={draft.volumeNumber}
            suggestions={suggestions.series}
            onSeriesChange={registration.changeSeries}
            onVolumeChange={(volume) => update('volumeNumber', volume)}
          />
          <LabelFields
            label={draft.label}
            labelNumber={draft.labelNumber}
            onChange={(change) =>
              registration.setDraft((current) => ({ ...current, ...change }))
            }
          />
          {registration.seriesSource &&
            (draft.seriesName || draft.volumeNumber) && (
              <p
                className="-mt-2 flex items-center gap-1 text-xs text-muted-foreground sm:col-span-2"
                data-testid="series-source-note"
              >
                {say('registration-form.p-2')}
              </p>
            )}
          <ReadingStatusField
            value={draft.readingStatus}
            onChange={(status) => update('readingStatus', status)}
          />
          <GenresField
            value={draft.genres}
            onChange={registration.chooseGenres}
          />
          <LocationField
            value={draft.locationName}
            suggestions={suggestions.locations}
            onChange={(name) => update('locationName', name)}
          />
          <Field label={say('registration-form.label-2')} wide>
            <input
              id="price-code"
              className={inputClassName}
              inputMode="numeric"
              maxLength={13}
              placeholder={say('registration-form.placeholder')}
              value={draft.priceCode}
              onChange={(event) =>
                registration.updatePriceCode(event.target.value)
              }
              onKeyDown={(event) => {
                if (event.key === 'Enter') event.preventDefault()
              }}
            />
            {looksLikePriceCode(draft.priceCode) && (
              <span className="mt-1.5 block text-xs text-muted-foreground">
                {say('registration-form.span', {
                  slice: draft.priceCode.slice(3, 7),
                })}{' '}
                {say('registration-form.span-2', {
                  value: draft.priceCode.startsWith('191')
                    ? say('registration-form.span-3')
                    : say('registration-form.span-4'),
                  toLocaleString: Number(
                    draft.priceCode.slice(7, 12),
                  ).toLocaleString('ja-JP'),
                })}
              </span>
            )}
          </Field>
          <Field label={say('registration-form.label-3')}>
            <AcquisitionConditionSelect
              value={draft.acquisitionCondition}
              onChange={(condition) =>
                update('acquisitionCondition', condition)
              }
            />
          </Field>
          <Field as="div" label={say('registration-form.label-4')}>
            <PriceInput
              label={say('registration-form.label-4')}
              value={{ kind: draft.priceKind, text: draft.purchasePrice }}
              onChange={(price) =>
                registration.setDraft((current) => ({
                  ...current,
                  purchasePrice: price.text,
                  priceKind: price.kind,
                }))
              }
            />
            {priceFromCode(draft.priceCode) && (
              <span className="mt-1.5 block text-xs text-muted-foreground">
                {say('registration-form.span-5')}
              </span>
            )}
          </Field>
          <TagsField
            value={draft.tags}
            suggestions={suggestions.tags}
            onChange={(tags) => update('tags', tags)}
          />
        </div>
      </div>
      <RegistrationDetails
        draft={draft}
        shown={registration.showDetails}
        onShownChange={registration.setShowDetails}
        update={update}
      />
      <div className="mt-6 flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" onClick={registration.cancel}>
          {say('registration-form.button-2')}
        </Button>
        <Button
          type="submit"
          disabled={
            registration.saving || !draft.isbn.trim() || !draft.title.trim()
          }
        >
          {registration.saving
            ? say('registration-form.button-3')
            : say('registration-form.button-4')}
        </Button>
      </div>
    </form>
  )
}
