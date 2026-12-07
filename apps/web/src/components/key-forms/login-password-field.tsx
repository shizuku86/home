import { inputClassName } from '#/components/auth-card'

/** The login password, as these forms ask for it. */
export function LoginPasswordField({
  value,
  onChange,
  label = 'パスワード',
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
