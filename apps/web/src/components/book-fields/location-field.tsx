import { Field } from '#/components/form-field'
import { SuggestedInput } from './suggested-input'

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
    <Field label="しまっている場所（任意）">
      <SuggestedInput
        suggestions={suggestions}
        placeholder="リビングの本棚 など"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </Field>
  )
}
