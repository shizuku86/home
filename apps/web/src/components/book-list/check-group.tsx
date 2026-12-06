export function CheckGroup({
  legend,
  options,
  selected,
  onChange,
  children,
}: {
  legend: string
  options: { value: string; label: string }[]
  selected: readonly string[]
  onChange: (values: string[]) => void
  children?: React.ReactNode
}) {
  const toggle = (value: string, checked: boolean) =>
    onChange(
      checked
        ? [...selected, value]
        : selected.filter((item) => item !== value),
    )
  return (
    <fieldset className="min-w-0">
      <legend className="text-xs font-medium text-muted-foreground">
        {legend}
      </legend>
      {children}
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2">
        {options.map((option) => (
          <label
            className="inline-flex min-h-8 items-center gap-2 text-sm"
            key={option.value}
          >
            <input
              checked={selected.includes(option.value)}
              className="size-4 accent-current"
              type="checkbox"
              onChange={(event) => toggle(option.value, event.target.checked)}
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
