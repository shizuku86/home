import { ReadingStatusPicker } from '#/components/book-classification-inputs'
import { Field } from '#/components/form-field'
import type { ReadingStatus } from '../../../../shared/book-classification'

import { textOf } from '#/lib/text/text'
import bookFieldsText from '#/text/book-fields.gen'

const say = textOf(bookFieldsText)
export function ReadingStatusField({
  value,
  onChange,
}: {
  value: ReadingStatus
  onChange: (status: ReadingStatus) => void
}) {
  return (
    <Field as="div" label={say('reading-status-field.label')} wide>
      <ReadingStatusPicker value={value} onChange={onChange} />
    </Field>
  )
}
