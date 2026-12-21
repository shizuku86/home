import { useEffect, useId, useState } from 'react'
import { Star } from 'lucide-react'

import {
  isValidRating,
  maxRating,
  minRating,
} from '../../../shared/book-classification'

import { inputClassName } from '#/components/auth-card'
import { Button } from '#/components/ui/button'
import type { RatingSummary } from '../../../shared/ratings'
import { cn } from '#/lib/utils'

import { textOf } from '#/lib/text/text'
import appText from '#/text/app.gen'

const say = textOf(appText)
export const ratingValues = [1, 2, 3, 4, 5] as const

/** `4` → `4.0`, `3.7` → `3.7`. */
export const formatRating = (rating: number) => rating.toFixed(1)

/** How much of the star for `value` is lit: 1, 0, or a part such as 0.7. */
function starFill(value: number, rating: number) {
  return Math.max(0, Math.min(1, rating - (value - 1)))
}

/** One star, lit by `fill` (0 to 1) from the left. */
function PartialStar({ fill, className }: { fill: number; className: string }) {
  return (
    <span className={cn('relative inline-block', className)}>
      <Star
        aria-hidden="true"
        className={cn('absolute inset-0 size-full text-muted-foreground/40')}
      />
      {fill > 0 && (
        <span
          className="absolute inset-y-0 left-0 overflow-hidden"
          style={{ width: `${fill * 100}%` }}
        >
          <Star
            aria-hidden="true"
            className={cn('fill-amber-400 text-amber-400', className)}
          />
        </span>
      )}
    </span>
  )
}

/**
 * Read-only stars with the score, such as `★★★★☆ 3.7`: the last star is lit
 * in part. Renders nothing when unrated.
 */
export function RatingStars({
  rating,
  className,
}: {
  rating: number | null | undefined
  className?: string
}) {
  if (rating == null) return null
  return (
    <span
      aria-label={say('rating.aria-label', {
        formatRating: formatRating(rating),
      })}
      className={cn('inline-flex items-center gap-0.5', className)}
      role="img"
    >
      {ratingValues.map((value) => (
        <PartialStar
          className="size-3.5"
          fill={starFill(value, rating)}
          key={value}
        />
      ))}
      <span
        aria-hidden="true"
        className="ml-1 text-xs font-medium tabular-nums text-muted-foreground"
      >
        {formatRating(rating)}
      </span>
    </span>
  )
}

/** Reads `3.7` or `３．７` as a score, or null when it is not 1.0–5.0 by 0.1. */
export function parseRatingInput(text: string) {
  const value = Number(text.normalize('NFKC').trim())
  if (!text.trim() || !isValidRating(value)) return null
  return Math.round(value * 10) / 10
}

/**
 * Five star buttons for whole scores, plus a number field for decimals such
 * as 3.7. Pressing a star saves at once; the field saves with its button or
 * Enter.
 */
export function RatingPicker({
  value,
  disabled,
  onChange,
}: {
  value: number | null | undefined
  disabled?: boolean
  onChange: (rating: number | null) => void
}) {
  const inputId = useId()
  const [text, setText] = useState(value == null ? '' : formatRating(value))
  const [invalid, setInvalid] = useState(false)
  useEffect(() => {
    setText(value == null ? '' : formatRating(value))
    setInvalid(false)
  }, [value])
  const submit = () => {
    const rating = parseRatingInput(text)
    if (rating === null) {
      setInvalid(true)
      return
    }
    setInvalid(false)
    // Saving the same score still saves: it may go to another scope, such
    // as the whole series instead of this book.
    onChange(rating)
  }

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <div
        className="flex items-center gap-1"
        role="group"
        aria-label={say('rating.aria-label-3')}
      >
        {ratingValues.map((rating) => (
          <button
            aria-label={say('rating.aria-label-2', { rating })}
            aria-pressed={value === rating}
            className="rounded-md p-1 hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50"
            disabled={disabled}
            key={rating}
            type="button"
            onClick={() => onChange(rating)}
          >
            <PartialStar
              className="size-6"
              fill={value == null ? 0 : starFill(rating, value)}
            />
          </button>
        ))}
      </div>
      <form
        className="flex items-center gap-1.5"
        onSubmit={(event) => {
          event.preventDefault()
          submit()
        }}
      >
        <label className="sr-only" htmlFor={inputId}>
          {say('rating.label', { minRating, maxRating })}
        </label>
        <input
          aria-describedby={invalid ? `${inputId}-error` : undefined}
          aria-invalid={invalid || undefined}
          className={cn(inputClassName, 'h-9 w-20 tabular-nums')}
          disabled={disabled}
          id={inputId}
          // Text, not a number field, so full-width ３．７ from an IME works.
          inputMode="decimal"
          placeholder="3.5"
          type="text"
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <Button disabled={disabled} size="sm" type="submit" variant="outline">
          {say('rating.button')}
        </Button>
      </form>
      {value != null && (
        <button
          className="text-xs text-muted-foreground underline underline-offset-4 disabled:opacity-50"
          disabled={disabled}
          type="button"
          onClick={() => onChange(null)}
        >
          {say('rating.button-2')}
        </button>
      )}
      {invalid && (
        <p
          className="w-full text-xs text-destructive"
          id={`${inputId}-error`}
          role="alert"
        >
          {say('rating.p')}
        </p>
      )}
    </div>
  )
}

/**
 * A series' scores: the shared one when every rated volume agrees, else the
 * average with the lowest and highest.
 */
export function RatingSummaryView({
  summary,
  className,
}: {
  summary: RatingSummary | null
  className?: string
}) {
  if (!summary) return null
  if (summary.kind === 'same')
    return <RatingStars className={className} rating={summary.value} />
  return (
    <span
      className={cn('inline-flex flex-wrap items-center gap-x-1.5', className)}
    >
      <RatingStars rating={summary.average} />
      <span className="text-xs text-muted-foreground tabular-nums">
        {say('rating.span', {
          formatRating: formatRating(summary.min),
          formatRating2: formatRating(summary.max),
          rated: summary.rated,
        })}
      </span>
    </span>
  )
}
