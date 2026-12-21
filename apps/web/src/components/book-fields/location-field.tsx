import { Field } from '#/components/form-field'
import { SuggestedInput } from './suggested-input'

import { textOf } from '#/lib/text/text'
import bookFieldsText from '#/text/book-fields.gen'

const say = textOf(bookFieldsText)
/** Where a copy is usually kept. */
export function LocationField({
  value,
  suggestions,
  onChange,
}: {
  value: string
  /** The places already used. */
  suggestions: readonly string[]
  onChange: (locationName: string) => void
}) {
  return (
    <Field label={say('location-field.label')}>
      <SuggestedInput
        suggestions={suggestions}
        placeholder={say('location-field.placeholder')}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </Field>
  )
}
