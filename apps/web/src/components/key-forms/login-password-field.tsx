import { inputClassName } from '#/components/auth-card'

import { textOf } from '#/lib/text/text'
import keyFormsText from '#/text/key-forms.gen'

const say = textOf(keyFormsText)
/** The login password, as these forms ask for it. */
export function LoginPasswordField({
  value,
  onChange,
  label = say('login-password-field.text'),
}: {
  value: string
  onChange: (value: string) => void
  label?: string
}) {
  return (
    <label className="block space-y-1.5 text-sm font-medium">
      {label}
      <input
        className={inputClassName}
        type="password"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete="current-password"
        required
      />
    </label>
  )
}
