import { GenrePicker } from '#/components/book-classification-inputs'
import { Field } from '#/components/form-field'
import type { BookGenre } from '../../../../shared/book-classification'

import { textOf } from '#/lib/text/text'
import bookFieldsText from '#/text/book-fields.gen'

const say = textOf(bookFieldsText)
export function GenresField({
  value,
  onChange,
}: {
  value: readonly BookGenre[]
  onChange: (genres: BookGenre[]) => void
}) {
  return (
    <Field as="div" label={say('genres-field.label')} wide>
      <GenrePicker value={value} onChange={onChange} />
    </Field>
  )
}
