import { useId } from 'react'

import { Field } from '#/components/form-field'
import { TagInput } from '#/components/tag-input'

import { textOf } from '#/lib/text/text'
import bookFieldsText from '#/text/book-fields.gen'

const say = textOf(bookFieldsText)
export function TagsField({
  value,
  suggestions,
  onChange,
}: {
  value: string[]
  /** The tags already used. */
  suggestions: string[]
  onChange: (tags: string[]) => void
}) {
  const id = useId()
  return (
    <Field label={say('tags-field.label')} wide>
      <TagInput
        id={id}
        suggestions={suggestions}
        tags={value}
        onChange={onChange}
      />
    </Field>
  )
}
