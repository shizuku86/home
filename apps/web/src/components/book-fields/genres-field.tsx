import { GenrePicker } from '#/components/book-classification-inputs'
import { Field } from '#/components/form-field'
import type { BookGenre } from '../../../../shared/book-classification'

export function GenresField({
  value,
  onChange,
}: {
  value: readonly BookGenre[]
  onChange: (genres: BookGenre[]) => void
}) {
  return (
    <Field as="div" label="ジャンル（複数可）" wide>
      <GenrePicker value={value} onChange={onChange} />
    </Field>
  )
}
