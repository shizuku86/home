import { ExternalLink } from 'lucide-react'
import { inputClassName } from '#/components/auth-card'
import { AmazonProductUrlInput } from '#/components/book-fields/amazon-product-url-input'
import { LanguageSelect } from '#/components/book-fields/language-select'
import { Field } from '#/components/form-field'
import { SegmentedControl } from '#/components/ui/segmented-control'
import { amazonSearchUrl } from '../../../../shared/amazon-url'
import type { RegistrationDraft } from './registration-draft'

import { textOf } from '#/lib/text/text'
import bookRegistrationText from '#/text/book-registration.gen'

const say = textOf(bookRegistrationText)
/** The fields a lookup usually fills: shown when one is missing, or asked. */
export function RegistrationDetails({
  draft,
  shown,
  onShownChange,
  update,
}: {
  draft: RegistrationDraft
  shown: boolean
  onShownChange: (shown: boolean) => void
  update: <TKey extends keyof RegistrationDraft>(
    key: TKey,
    value: RegistrationDraft[TKey],
  ) => void
}) {
  return (
    <section
      aria-label={say('registration-details.aria-label')}
      className="mt-6 rounded-xl border p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-medium">
          {say('registration-details.h3')}
        </h3>
        <SegmentedControl
          label={say('registration-details.label')}
          options={[
            { value: 'hidden', label: say('registration-details.label-2') },
            { value: 'shown', label: say('registration-details.label-3') },
          ]}
          value={shown ? 'shown' : 'hidden'}
          onChange={(value) => onShownChange(value === 'shown')}
        />
      </div>
      <div className={shown ? 'mt-4 grid gap-4 sm:grid-cols-2' : 'hidden'}>
        <Field label="ISBN" required wide>
          <input
            className={inputClassName}
            inputMode="numeric"
            required
            value={draft.isbn}
            onChange={(event) => update('isbn', event.target.value)}
          />
        </Field>
        <Field label={say('registration-details.label-4')} wide>
          <input
            className={inputClassName}
            value={draft.subtitle}
            onChange={(event) => update('subtitle', event.target.value)}
          />
        </Field>
        <Field label={say('registration-details.label-5')}>
          <LanguageSelect
            value={draft.language}
            onChange={(language) => update('language', language)}
          />
        </Field>
        <Field label={say('registration-draft.filter-2')}>
          <input
            className={inputClassName}
            value={draft.publisher}
            onChange={(event) => update('publisher', event.target.value)}
          />
        </Field>
        <Field label={say('registration-draft.filter-3')}>
          <input
            className={inputClassName}
            placeholder="2003-06"
            value={draft.publishedDate}
            onChange={(event) => update('publishedDate', event.target.value)}
          />
        </Field>
        <Field label={say('registration-details.label-6')} wide>
          <input
            className={inputClassName}
            type="url"
            value={draft.coverImageUrl}
            onChange={(event) => update('coverImageUrl', event.target.value)}
          />
        </Field>
        <Field label={say('registration-details.label-7')} wide>
          <AmazonProductUrlInput
            value={draft.amazonProductUrl}
            onChange={(url) => update('amazonProductUrl', url)}
          />
          <span className="mt-1.5 block text-xs text-muted-foreground">
            {say('registration-details.span')}
            <a
              className="mx-1 inline-flex items-center gap-1 font-medium underline underline-offset-4"
              href={
                draft.amazonUrl ||
                amazonSearchUrl(draft.isbn.replace(/[-\s]/g, ''))
              }
              target="_blank"
              rel="noreferrer"
            >
              {say('registration-details.a')}{' '}
              <ExternalLink className="size-3" />
            </a>
            {say('registration-details.span-2')}
          </span>
        </Field>
        <Field label={say('registration-details.label-8')} wide>
          <textarea
            className={`${inputClassName} min-h-24 py-2`}
            value={draft.description}
            onChange={(event) => update('description', event.target.value)}
          />
        </Field>
      </div>
    </section>
  )
}
