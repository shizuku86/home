import { inputClassName } from '#/components/auth-card'
import { Field } from '#/components/form-field'

import { textOf } from '#/lib/text/text'
import bookFieldsText from '#/text/book-fields.gen'

const say = textOf(bookFieldsText)
/** A book's label (レーベル) and its number within it. */
export function LabelFields({
  label,
  labelNumber,
  onChange,
}: {
  label: string
  labelNumber: string
  onChange: (change: { label?: string; labelNumber?: string }) => void
}) {
  return (
    <>
      <Field label={say('label-fields.label')}>
        <input
          className={inputClassName}
          placeholder={say('label-fields.placeholder')}
          value={label}
          onChange={(event) => onChange({ label: event.target.value })}
        />
      </Field>
      <Field label={say('label-fields.label-2')}>
        <input
          className={inputClassName}
          placeholder={say('label-fields.placeholder-2')}
          value={labelNumber}
          onChange={(event) => onChange({ labelNumber: event.target.value })}
        />
      </Field>
    </>
  )
}
