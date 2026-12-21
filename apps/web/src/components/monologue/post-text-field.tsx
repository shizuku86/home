import { inputClassName } from '#/components/auth-card'
import { maxPostLength } from '#/lib/monologue/monologue-types'
import monologueText from '#/text/monologue.gen'
import { textOf } from '#/lib/text/text'

const say = textOf(monologueText)

/** Characters as a person counts them (an emoji is one). */
export const lengthOf = (text: string) => [...text].length

/** The text of a post, with how much of it is used. */
export function PostTextField({
  value,
  label,
  onChange,
}: {
  value: string
  label: string
  onChange: (value: string) => void
}) {
  const length = lengthOf(value)
  const over = length > maxPostLength
  return (
    <label className="block">
      <span className="sr-only">{label}</span>
      <textarea
        aria-invalid={over || undefined}
        className={`${inputClassName} min-h-28 resize-y leading-relaxed`}
        placeholder={say('compose.placeholder')}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      <span
        className={`mt-1 block text-right text-xs tabular-nums ${over ? 'text-destructive' : 'text-muted-foreground'}`}
      >
        {length.toLocaleString('ja-JP')} /{' '}
        {maxPostLength.toLocaleString('ja-JP')}
      </span>
    </label>
  )
}
