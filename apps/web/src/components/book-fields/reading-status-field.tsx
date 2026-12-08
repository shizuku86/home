import { ReadingStatusPicker } from '#/components/book-classification-inputs'
import { Field } from '#/components/form-field'
import type { ReadingStatus } from '../../../../shared/book-classification'

export function ReadingStatusField({
  value,
  onChange,
}: {
  value: ReadingStatus
  onChange: (status: ReadingStatus) => void
}) {
  return (
    <Field as="div" label="読書状態" wide>
      <ReadingStatusPicker value={value} onChange={onChange} />
    </Field>
  )
}
