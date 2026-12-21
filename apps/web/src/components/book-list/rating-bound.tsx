import { useEffect, useState } from 'react'
import { inputClassName } from '#/components/auth-card'
import { parseRatingInput } from '#/components/rating'

import { textOf } from '#/lib/text/text'
import bookListText from '#/text/book-list.gen'

const say = textOf(bookListText)
/** One end of the score range; applied once the text is a valid score. */
export function RatingBound({
  id,
  label,
  placeholder,
  value,
  onChange,
}: {
  id: string
  label: string
  placeholder: string
  value: number | undefined
  onChange: (value: number | undefined) => void
}) {
  const [text, setText] = useState(value == null ? '' : value.toFixed(1))
  // Follows outside changes (clearing filters) without rewriting `3.` or
  // `３．５` while it is being typed.
  useEffect(() => {
    setText((current) =>
      parseRatingInput(current) === (value ?? null)
        ? current
        : value == null
          ? ''
          : value.toFixed(1),
    )
  }, [value])
  const invalid = text.trim() !== '' && parseRatingInput(text) === null
  return (
    <label className="inline-flex items-center gap-1.5" htmlFor={id}>
      <span className="text-xs text-muted-foreground">
        {say('rating-bound.span', { label })}
      </span>
      <input
        aria-invalid={invalid || undefined}
        className={`${inputClassName} h-9 w-20 tabular-nums`}
        id={id}
        inputMode="decimal"
        placeholder={placeholder}
        type="text"
        value={text}
        onChange={(event) => {
          const next = event.target.value
          setText(next)
          if (!next.trim()) onChange(undefined)
          else {
            const rating = parseRatingInput(next)
            if (rating !== null) onChange(rating)
          }
        }}
      />
    </label>
  )
}
