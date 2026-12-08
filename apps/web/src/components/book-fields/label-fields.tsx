import { inputClassName } from '#/components/auth-card'
import { Field } from '#/components/form-field'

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
      <Field label="レーベル（任意）">
        <input
          className={inputClassName}
          placeholder="角川文庫、ジャンプコミックス など"
          value={label}
          onChange={(event) => onChange({ label: event.target.value })}
        />
      </Field>
      <Field label="レーベル番号（任意）">
        <input
          className={inputClassName}
          placeholder="す-12-01、KCA437-1 など"
          value={labelNumber}
          onChange={(event) => onChange({ labelNumber: event.target.value })}
        />
      </Field>
    </>
  )
}
