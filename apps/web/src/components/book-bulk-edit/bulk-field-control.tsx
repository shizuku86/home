import {
  bookGenreLabels,
  bookGenres,
  readingStatusLabels,
  readingStatuses,
} from '../../../../shared/book-classification'
import type { ReadingStatus } from '../../../../shared/book-classification'
import { inputClassName } from '#/components/auth-card'
import { AuthorInput } from '#/components/author-input'
import { PriceInput } from '#/components/price-input'
import type { Draft } from './bulk-draft'
import { fields } from './bulk-fields'
import type { Field, TextField } from './bulk-fields'
import { LanguageSelect } from '#/components/book-fields/language-select'
import { SuggestedInput } from '#/components/book-fields/suggested-input'

import { textOf } from '#/lib/text/text'
import bookBulkEditText from '#/text/book-bulk-edit.gen'

const say = textOf(bookBulkEditText)
/** The input of one chosen setting: what it is to become. */
export function BulkFieldControl({
  field,
  draft,
  suggestions,
  onChange,
}: {
  field: Field
  draft: Draft
  suggestions: Record<TextField | 'authors', string[]>
  onChange: (draft: Draft) => void
}) {
  switch (field) {
    case 'readingStatus':
      return (
        <select
          aria-label={say('bulk-field-control.aria-label')}
          className={inputClassName}
          value={draft.status}
          onChange={(event) =>
            onChange({
              ...draft,
              status: event.target.value as ReadingStatus,
            })
          }
        >
          {readingStatuses.map((option) => (
            <option key={option} value={option}>
              {readingStatusLabels[option]}
            </option>
          ))}
        </select>
      )
    case 'visibility':
      return (
        <select
          aria-label={say('bulk-field-control.aria-label-2')}
          className={inputClassName}
          value={draft.visible ? 'public' : 'private'}
          onChange={(event) =>
            onChange({ ...draft, visible: event.target.value === 'public' })
          }
        >
          <option value="public">{say('bulk-field-control.option')}</option>
          <option value="private">{say('bulk-field-control.option-2')}</option>
        </select>
      )
    case 'coverApproved':
      return (
        <>
          <select
            aria-label={say('bulk-field-control.aria-label-3')}
            className={inputClassName}
            value={draft.approve ? 'good' : 'check'}
            onChange={(event) =>
              onChange({ ...draft, approve: event.target.value === 'good' })
            }
          >
            <option value="good">{say('bulk-draft.message-2')}</option>
            <option value="check">{say('bulk-draft.message-3')}</option>
          </select>
          <span className="mt-1 block text-xs text-muted-foreground">
            {say('bulk-field-control.span')}
          </span>
        </>
      )
    case 'purchasePrice':
      return (
        <>
          <PriceInput
            label={say('bulk-field-control.label')}
            value={draft.price}
            onChange={(price) => onChange({ ...draft, price })}
          />
          <span className="mt-1 block text-xs text-muted-foreground">
            {say('bulk-field-control.span-2')}
          </span>
        </>
      )
    case 'genres':
      return (
        <div
          aria-label={say('bulk-field-control.aria-label-4')}
          className="flex flex-wrap gap-x-4 gap-y-2"
          role="group"
        >
          {bookGenres.map((genre) => (
            <label
              className="inline-flex min-h-8 items-center gap-2 text-sm"
              key={genre}
            >
              <input
                checked={draft.genres.includes(genre)}
                className="size-4"
                type="checkbox"
                onChange={(event) =>
                  onChange({
                    ...draft,
                    genres: event.target.checked
                      ? [...draft.genres, genre]
                      : draft.genres.filter((item) => item !== genre),
                  })
                }
              />
              {bookGenreLabels[genre]}
            </label>
          ))}
        </div>
      )
    case 'authors':
      return (
        <>
          <AuthorInput
            id="bulk-authors"
            authors={draft.authors}
            suggestions={suggestions.authors}
            onChange={(authors) => onChange({ ...draft, authors })}
          />
          <span className="mt-1 block text-xs text-muted-foreground">
            {say('bulk-field-control.span-3')}
          </span>
        </>
      )
    case 'language':
      return (
        <LanguageSelect
          aria-label={say('bulk-field-control.aria-label-5')}
          value={draft.language}
          onChange={(language) => onChange({ ...draft, language })}
        />
      )
    default: {
      const textField = field
      const tags = textField === 'addTags' || textField === 'removeTags'
      return (
        <>
          <SuggestedInput
            suggestions={suggestions[textField]}
            aria-label={
              tags
                ? textField === 'addTags'
                  ? say('bulk-field-control.aria-label-6')
                  : say('bulk-field-control.aria-label-7')
                : say('bulk-field-control.aria-label-8', {
                    value: fields[field],
                  })
            }
            placeholder={
              tags
                ? say('bulk-field-control.placeholder')
                : field === 'temporaryLocation'
                  ? say('bulk-field-control.placeholder-2')
                  : say('bulk-field-control.placeholder-3')
            }
            value={draft.text[textField]}
            onChange={(event) =>
              onChange({
                ...draft,
                text: { ...draft.text, [textField]: event.target.value },
              })
            }
          />
        </>
      )
    }
  }
}
