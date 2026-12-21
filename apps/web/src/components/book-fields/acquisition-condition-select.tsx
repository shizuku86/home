import { inputClassName } from '#/components/auth-card'
import type { Condition } from '#/lib/books/stored-book'

import { textOf } from '#/lib/text/text'
import bookFieldsText from '#/text/book-fields.gen'

const say = textOf(bookFieldsText)
/** Whether a copy was bought new or used. */
export function AcquisitionConditionSelect({
  value,
  onChange,
}: {
  value: Condition
  onChange: (condition: Condition) => void
}) {
  return (
    <select
      className={inputClassName}
      value={value}
      onChange={(event) => onChange(event.target.value as Condition)}
    >
      <option value="unknown">
        {say('acquisition-condition-select.option')}
      </option>
      <option value="new">
        {say('acquisition-condition-select.option-2')}
      </option>
      <option value="used">
        {say('acquisition-condition-select.option-3')}
      </option>
    </select>
  )
}
