import { useEffect, useState } from 'react'

import { bookRequest, patchBook } from '#/components/book-detail/book-request'
import { useBookChange } from '#/components/book-detail/use-book-change'
import type { BookView } from '#/lib/books/book-view'
import { cn } from '#/lib/utils'
import {
  canRate,
  readingStatusLabels,
  readingStatuses,
} from '../../../../shared/book-classification'
import type { ReadingStatus } from '../../../../shared/book-classification'
import { NewChoice } from '../new-choice'
import { NewRatingPicker } from './new-rating'
import { TagRows } from './register/register-parts'

import { textOf } from '#/lib/text/text'
import newLibraryEditText from '#/text/new-library-edit.gen'

const say = textOf(newLibraryEditText)

// What the right column changes at once, without opening 編集する: the
// reading status, the rating and new tags. Each saves as soon as it is
// chosen and says so under itself; until the whole book has been read,
// they wait.

/** A part of the right column, with its name and the line its saving says. */
function QuickPart({
  name,
  said,
  failed,
  children,
}: {
  name: string
  said: string | undefined
  failed: boolean
  children: React.ReactNode
}) {
  return (
    <section aria-label={name}>
      <h3 className="mb-1.5 text-n-xs font-bold text-n-muted">{name}</h3>
      {children}
      {/* Always in place, so what follows does not jump as it changes. */}
      <p
        role={failed ? 'alert' : 'status'}
        className={cn(
          'mt-1 min-h-4 text-n-xs',
          failed ? 'text-n-danger' : 'text-n-muted',
        )}
      >
        {said}
      </p>
    </section>
  )
}

/** One change of a part: its saving, and what it said (cleared by the next). */
function useQuick() {
  const change = useBookChange()
  const [message, setMessage] = useState<string>()
  return {
    saving: change.saving,
    said: change.error ?? message,
    failed: !!change.error,
    clearError: change.clearError,
    run: (save: () => Promise<string>, failed: string) => {
      setMessage(undefined)
      return change.run(
        async () => setMessage(await save()),
        () => failed,
      )
    },
  }
}

export function QuickStatus({
  book,
  onChanged,
}: {
  book: BookView | undefined
  onChanged: (book: BookView) => void
}) {
  const quick = useQuick()
  const current = book?.readingStatus ?? 'unread'
  const change = (status: ReadingStatus) => {
    if (!book || status === current) return
    void quick.run(async () => {
      onChanged(await patchBook(book.id, { readingStatus: status }))
      return say('status.saved', { value: readingStatusLabels[status] })
    }, say('status.failed'))
  }
  return (
    <QuickPart name={say('status')} said={quick.said} failed={quick.failed}>
      <NewChoice
        legend={say('status')}
        legendHidden
        fill
        disabled={!book || quick.saving}
        options={readingStatuses.map((value) => ({
          value,
          label: readingStatusLabels[value],
        }))}
        value={current}
        onChange={change}
      />
    </QuickPart>
  )
}

/**
 * The rating. A manga in a series is rated as the whole series by
 * default (one story spans every volume); other books one by one, with
 * the series as a choice.
 */
export function QuickRating({
  book,
  onChanged,
}: {
  book: BookView | undefined
  onChanged: (book: BookView) => void
}) {
  const quick = useQuick()
  const inSeries = !!book?.seriesId
  const mangaSeries = !!book?.seriesId && book.genres.includes('manga')
  const [scope, setScope] = useState<'series' | 'book'>(
    mangaSeries ? 'series' : 'book',
  )
  // The full book arrives after the list's: its genres choose the default.
  useEffect(() => setScope(mangaSeries ? 'series' : 'book'), [mangaSeries])
  const ratable = canRate(book?.readingStatus ?? 'unread')
  const { clearError } = quick
  // A line about rating says nothing once the status has changed.
  useEffect(() => clearError(), [ratable, clearError])
  const rate = (rating: number | null) => {
    if (!book) return
    void quick.run(async () => {
      const url = `/${book.id}`
      if (scope === 'series' && book.seriesId) {
        const { updated } = await bookRequest<{ updated: number }>(
          `/series/${encodeURIComponent(book.seriesId)}/rating`,
          'PUT',
          { rating },
        )
        onChanged(await bookRequest<BookView>(url, 'GET'))
        return rating
          ? say('rating.series-saved', { count: updated })
          : say('rating.series-cleared', { count: updated })
      }
      onChanged(await patchBook(book.id, { rating }))
      return rating ? say('rating.saved') : say('rating.cleared')
    }, say('rating.failed'))
  }
  return (
    <QuickPart
      name={say('rating')}
      said={ratable ? quick.said : undefined}
      failed={ratable && quick.failed}
    >
      {book && !ratable ? (
        <p className="text-n-xs text-n-muted">{say('rating.unread')}</p>
      ) : (
        <div className="grid gap-2">
          <NewRatingPicker
            value={book?.rating}
            disabled={!book || quick.saving}
            onChange={rate}
          />
          {inSeries && (
            <NewChoice
              legend={say('rating.scope')}
              legendHidden
              fill
              disabled={quick.saving}
              options={[
                { value: 'series', label: say('rating.scope.series') },
                { value: 'book', label: say('rating.scope.book') },
              ]}
              value={scope}
              onChange={setScope}
            />
          )}
        </div>
      )}
    </QuickPart>
  )
}

/**
 * Adding tags. Only the new ones are sent, so tags added elsewhere since
 * are kept; taking one off is left to 編集する, so a stray tap drops none.
 */
export function QuickTags({
  book,
  suggestions,
  onChanged,
}: {
  book: BookView | undefined
  suggestions: readonly string[]
  onChanged: (book: BookView) => void
}) {
  const quick = useQuick()
  const tags = book?.tags ?? []
  const add = (next: string[]) => {
    if (!book) return
    const added = next.filter((tag) => !tags.includes(tag))
    if (!added.length) return
    void quick.run(async () => {
      onChanged(
        await bookRequest<BookView>(`/${book.id}/tags`, 'POST', {
          tags: added,
        }),
      )
      return say('tags.saved', { tags: added.join(say('tags.join')) })
    }, say('tags.failed'))
  }
  return (
    <QuickPart
      name={say('tags')}
      said={quick.said ?? say('tags.note')}
      failed={quick.failed}
    >
      <TagRows
        tags={tags}
        suggestions={suggestions}
        removable={false}
        disabled={!book || quick.saving}
        label={say('tags.add')}
        onChange={add}
      />
    </QuickPart>
  )
}
