import { inputClassName } from '#/components/auth-card'

/** The hour a day starts at, for counting a night to the day before. */
export function DayStartSelect({
  value,
  disabled,
  onChange,
}: {
  value: number
  disabled: boolean
  onChange: (hour: number) => void
}) {
  return (
    <label className="grid gap-1 text-sm font-medium">
      一日の区切り
      <select
        className={inputClassName}
        disabled={disabled}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      >
        {Array.from({ length: 24 }, (_, hour) => (
          <option key={hour} value={hour}>
            {hour}時
          </option>
        ))}
      </select>
      <span className="text-xs font-normal text-muted-foreground">
        この時刻から次の日として数えます。夜ふかしして0時を過ぎても、この時刻までは前の日です。
      </span>
    </label>
  )
}
