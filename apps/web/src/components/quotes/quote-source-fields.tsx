import { inputClassName } from '#/components/auth-card'
import { Button } from '#/components/ui/button'
import { urlOf } from '#/lib/quotes/quote-fields'
import { quoteLimits } from '#/lib/quotes/quote-types'
import { textOf } from '#/lib/text/text'
import quotesText from '#/text/quotes.gen'
import { BookPicker, authorsOf } from './book-picker'
import type { QuoteDraft } from './quote-draft'

const say = textOf(quotesText)

type SourceDraft = Pick<
  QuoteDraft,
  'title' | 'author' | 'url' | 'bookId' | 'where'
>

/** Where a quote is from: a book of the library or typed, and where in it. */
export function QuoteSourceFields({
  draft,
  onChange,
}: {
  draft: SourceDraft
  onChange: (change: Partial<SourceDraft>) => void
}) {
  const field = (
    key: 'title' | 'author' | 'url' | 'where',
    label: string,
    options: {
      placeholder?: string
      type?: string
      max: number
      /** Why the value cannot be kept, shown under it. */
      invalid?: string
    },
  ) => (
    <label className="block text-sm">
      {label}
      <input
        aria-describedby={options.invalid ? `quote-${key}-invalid` : undefined}
        aria-invalid={options.invalid ? true : undefined}
        className={`${inputClassName} mt-1`}
        maxLength={options.max}
        placeholder={options.placeholder}
        type={options.type ?? 'text'}
        value={draft[key]}
        onChange={(event) => onChange({ [key]: event.target.value })}
      />
      {options.invalid && (
        <span
          className="mt-1 block text-xs text-destructive"
          id={`quote-${key}-invalid`}
        >
          {options.invalid}
        </span>
      )}
    </label>
  )
  return (
    <fieldset className="space-y-3">
      <legend className="text-sm font-medium">{say('dialog.source')}</legend>
      {draft.bookId ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-sm">
          <span>{say('dialog.book-picked', { title: draft.title })}</span>
          <Button
            size="sm"
            type="button"
            variant="outline"
            onClick={() => onChange({ bookId: null })}
          >
            {say('dialog.book-unpick')}
          </Button>
        </div>
      ) : (
        <BookPicker
          onPick={(book) =>
            onChange({
              bookId: book.id,
              title: book.title,
              author: authorsOf(book),
            })
          }
        />
      )}
      {field('title', say('dialog.source-title'), {
        placeholder: say('dialog.source-title-placeholder'),
        max: quoteLimits.title,
      })}
      {field('author', say('dialog.source-author'), {
        max: quoteLimits.author,
      })}
      {field('url', say('dialog.source-url'), {
        type: 'url',
        placeholder: 'https://',
        max: quoteLimits.url,
        invalid:
          urlOf(draft.url) === undefined
            ? say('dialog.source-url-invalid')
            : undefined,
      })}
      {field('where', say('dialog.where'), {
        placeholder: say('dialog.where-placeholder'),
        max: quoteLimits.where,
      })}
    </fieldset>
  )
}
