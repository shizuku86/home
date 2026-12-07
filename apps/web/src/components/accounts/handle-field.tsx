import { inputClassName } from '#/components/auth-card'

/** What an ID may be, in words. */
export const handleRule = '半角の英小文字・数字・「_」で3〜20文字'

/** The account's ID (`@handle`), with its rule. */
export function HandleField({
  value,
  onChange,
}: {
  value: string
  onChange: (value: string) => void
}) {
  return (
    <label className="grid gap-1 text-sm font-medium">
      ID
      <span className="flex items-center gap-1">
        <span aria-hidden className="text-muted-foreground">
          @
        </span>
        <input
          autoCapitalize="none"
          autoComplete="off"
          className={inputClassName}
          maxLength={20}
          pattern="[a-z0-9_]{3,20}"
          required
          spellCheck={false}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      </span>
      <span className="text-xs font-normal text-muted-foreground">
        {handleRule}
        。あとから変えられますが、変えると前のIDのページは開けなくなります。
      </span>
    </label>
  )
}
