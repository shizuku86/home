import { useEffect, useId, useState } from 'react'
import { Star } from 'lucide-react'

import {
  formatRating,
  parseRatingInput,
  ratingValues,
} from '#/components/rating'
import { cn } from '#/lib/utils'
import { newButtonLook } from '../new-button-look'
import { newFieldLook } from '../new-field-look'
import type { RatingSummary } from '../../../../shared/ratings'

import { textOf } from '#/lib/text/text'
import newLibraryText from '#/text/new-library.gen'

const say = textOf(newLibraryText)

/** One star, lit from the left by `fill` (0 to 1). */
function PartStar({ fill }: { fill: number }) {
  return (
    <span className="relative inline-block size-3">
      <Star
        aria-hidden="true"
        className="absolute inset-0 size-full text-n-line"
      />
      {fill > 0 && (
        <span
          className="absolute inset-y-0 left-0 overflow-hidden"
          style={{ width: `${fill * 100}%` }}
        >
          <Star aria-hidden="true" className="size-3 fill-n-star text-n-star" />
        </span>
      )}
    </span>
  )
}

/**
 * A book's score as on the current page: five stars, the last lit in
 * part, and the number (`★★★★☆ 3.7`). Nothing when unrated.
 */
export function NewRatingStars({
  rating,
  className,
}: {
  rating: number | null | undefined
  className?: string
}) {
  if (rating == null) return null
  return (
    <span
      role="img"
      aria-label={say('rating', { rating: formatRating(rating) })}
      className={cn('flex items-center gap-px', className)}
    >
      {ratingValues.map((value) => (
        <PartStar
          key={value}
          fill={Math.max(0, Math.min(1, rating - (value - 1)))}
        />
      ))}
      <span
        aria-hidden="true"
        className="ml-1 text-n-xs text-n-muted tabular-nums"
      >
        {formatRating(rating)}
      </span>
    </span>
  )
}

/**
 * A series' scores: one shared score as stars, or the average as stars
 * with the lowest and highest beside it.
 */
export function NewRatingSummary({
  summary,
  className,
}: {
  summary: RatingSummary | null
  className?: string
}) {
  if (!summary) return null
  if (summary.kind === 'same')
    return <NewRatingStars rating={summary.value} className={className} />
  return (
    <span className={cn('block', className)}>
      <NewRatingStars rating={summary.average} />
      <span className="block text-n-xs text-n-muted tabular-nums">
        {say('rating-spread', {
          min: formatRating(summary.min),
          max: formatRating(summary.max),
        })}
      </span>
    </span>
  )
}

/**
 * Choosing a score: five stars for whole ones (pressing saves at once), a
 * box for decimals such as 3.7 saved by 保存 or Enter, and 評価を消す.
 */
export function NewRatingPicker({
  value,
  disabled,
  onChange,
}: {
  value: number | null | undefined
  disabled?: boolean
  onChange: (rating: number | null) => void
}) {
  const inputId = useId()
  const shown = value == null ? '' : formatRating(value)
  const [text, setText] = useState(shown)
  const [invalid, setInvalid] = useState(false)
  useEffect(() => {
    setText(shown)
    setInvalid(false)
  }, [shown])
  const submit = () => {
    const rating = parseRatingInput(text)
    if (rating === null) {
      setInvalid(true)
      return
    }
    setInvalid(false)
    onChange(rating)
  }
  return (
    <div className="grid gap-2">
      <div
        role="group"
        aria-label={say('rating-pick.stars')}
        className="flex items-center"
      >
        {ratingValues.map((rating) => (
          <button
            key={rating}
            type="button"
            aria-label={say('rating-pick.star', { rating })}
            aria-pressed={value === rating}
            disabled={disabled}
            className="rounded-full p-1 hover:bg-n-surface focus-visible:outline-2 focus-visible:outline-n-accent disabled:opacity-50"
            onClick={() => onChange(rating)}
          >
            <BigStar
              fill={
                value == null
                  ? 0
                  : Math.max(0, Math.min(1, value - (rating - 1)))
              }
            />
          </button>
        ))}
      </div>
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          submit()
        }}
      >
        <label htmlFor={inputId} className="sr-only">
          {say('rating-pick.box')}
        </label>
        <input
          id={inputId}
          type="text"
          // Text, not a number box, so ３．７ typed in full width works.
          inputMode="decimal"
          placeholder="3.5"
          disabled={disabled}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? `${inputId}-error` : undefined}
          className={cn(newFieldLook, 'h-9 w-20 text-n-sm tabular-nums')}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <button
          type="submit"
          disabled={disabled}
          className={newButtonLook('secondary', 'h-9 px-4 text-n-sm')}
        >
          {say('rating-pick.save')}
        </button>
        {/* Kept in its place while unrated, so nothing moves under the finger. */}
        <button
          type="button"
          disabled={disabled || value == null}
          className={cn(
            'h-9 px-1 text-n-xs text-n-muted underline underline-offset-4 hover:text-n-ink',
            value == null && 'invisible',
          )}
          onClick={() => onChange(null)}
        >
          {say('rating-pick.clear')}
        </button>
      </form>
      {invalid && (
        <p
          id={`${inputId}-error`}
          role="alert"
          className="text-n-xs text-n-danger"
        >
          {say('rating-pick.invalid')}
        </p>
      )}
    </div>
  )
}

/** A star of the picker, lit from the left by `fill`. */
function BigStar({ fill }: { fill: number }) {
  return (
    <span className="relative block size-6">
      <Star
        aria-hidden="true"
        className="absolute inset-0 size-full text-n-line"
      />
      {fill > 0 && (
        <span
          className="absolute inset-y-0 left-0 overflow-hidden"
          style={{ width: `${fill * 100}%` }}
        >
          <Star aria-hidden="true" className="size-6 fill-n-star text-n-star" />
        </span>
      )}
    </span>
  )
}
