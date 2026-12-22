import { Star } from 'lucide-react'

import { formatRating, ratingValues } from '#/components/rating'
import { cn } from '#/lib/utils'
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
