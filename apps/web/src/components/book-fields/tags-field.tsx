import { useId } from 'react'

import { Field } from '#/components/form-field'
import { TagInput } from '#/components/tag-input'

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
    <Field label="タグ（任意・複数可）" wide>
      <TagInput
        id={id}
        suggestions={suggestions}
        tags={value}
        onChange={onChange}
      />
    </Field>
  )
}
