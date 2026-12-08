import { inputClassName } from '#/components/auth-card'
import type { Condition } from '#/lib/books/stored-book'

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
      <option value="unknown">未設定</option>
      <option value="new">新品</option>
      <option value="used">中古</option>
    </select>
  )
}
