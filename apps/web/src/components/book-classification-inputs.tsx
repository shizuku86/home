import { Check } from 'lucide-react'

import {
  bookGenreLabels,
  bookGenres,
  readingStatusLabels,
  readingStatuses,
} from '../../../shared/book-classification'
import type {
  BookGenre,
  ReadingStatus,
} from '../../../shared/book-classification'

import { cn } from '#/lib/utils'

import { textOf } from '#/lib/text/text'
import appText from '#/text/app.gen'

const say = textOf(appText)
/** 積読 / 読書中 / 読了 / 挫折 switch as a radio group. */
export function ReadingStatusPicker({
  value,
  disabled,
  onChange,
}: {
  value: ReadingStatus
  disabled?: boolean
  onChange: (status: ReadingStatus) => void
}) {
  return (
    <div
      role="radiogroup"
      aria-label={say('book-classification-inputs.aria-label')}
      className="inline-flex max-w-full flex-wrap rounded-md border p-0.5"
    >
      {readingStatuses.map((status) => (
        <button
          key={status}
          type="button"
          role="radio"
          aria-checked={value === status}
          disabled={disabled}
          className={cn(
            'h-9 rounded px-4 text-sm transition-colors disabled:opacity-60',
            value === status
              ? 'bg-primary font-medium text-primary-foreground'
              : 'text-muted-foreground hover:bg-muted',
          )}
          onClick={() => onChange(status)}
        >
          {readingStatusLabels[status]}
        </button>
      ))}
    </div>
  )
}

/**
 * Any number of genres, such as 小説 and ライトノベル together, as check
 * boxes drawn as chips. The result keeps the fixed `bookGenres` order.
 */
export function GenrePicker({
  value,
  onChange,
}: {
  value: readonly BookGenre[]
  onChange: (genres: BookGenre[]) => void
}) {
  const check = (genre: BookGenre, checked: boolean) =>
    onChange(
      bookGenres.filter((item) =>
        item === genre ? checked : value.includes(item),
      ),
    )
  return (
    <div
      className="flex flex-wrap gap-1.5"
      role="group"
      aria-label={say('book-classification-inputs.aria-label-2')}
    >
      {bookGenres.map((genre) => {
        const selected = value.includes(genre)
        return (
          <label
            className={cn(
              'relative flex min-h-9 cursor-pointer items-center rounded-full border px-3 text-sm transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring',
              selected
                ? 'border-primary bg-primary font-medium text-primary-foreground'
                : 'text-muted-foreground hover:bg-muted',
            )}
            key={genre}
          >
            <input
              checked={selected}
              className="absolute inset-0 cursor-pointer appearance-none rounded-full opacity-0"
              type="checkbox"
              onChange={(event) => check(genre, event.target.checked)}
            />
            {selected && <Check aria-hidden="true" className="mr-1 size-3.5" />}
            {bookGenreLabels[genre]}
          </label>
        )
      })}
    </div>
  )
}

/** `小説・ライトノベル`, or an empty string without genres. */
export function formatGenres(genres: readonly BookGenre[] | undefined) {
  return (genres ?? [])
    .map((genre) => bookGenreLabels[genre])
    .join(say('book-classification-inputs.join'))
}

const statusStyles: Record<ReadingStatus, string> = {
  unread: 'bg-slate-100 text-slate-800',
  reading: 'bg-sky-100 text-sky-900',
  finished: 'bg-emerald-100 text-emerald-900',
  abandoned: 'bg-rose-100 text-rose-900',
}

export function ReadingStatusBadge({ status }: { status: ReadingStatus }) {
  return (
    <span
      className={cn(
        'inline-flex rounded-full px-2 py-0.5 text-xs font-medium',
        statusStyles[status],
      )}
    >
      {readingStatusLabels[status]}
    </span>
  )
}
