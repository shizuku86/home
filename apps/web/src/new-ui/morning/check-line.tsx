import { Check } from 'lucide-react'

import { cn } from '#/lib/utils'

/** One thing to do on a covering screen, checked once done. */
export function CheckLine({
  label,
  checked,
  disabled,
  onChange,
}: {
  label: string
  checked: boolean
  disabled: boolean
  onChange: (done: boolean) => void
}) {
  return (
    <label className="flex min-h-16 cursor-pointer items-center gap-4 p-4 has-[:disabled]:cursor-default has-[:focus-visible]:outline-2 has-[:focus-visible]:-outline-offset-2 has-[:focus-visible]:outline-n-accent">
      <input
        type="checkbox"
        className="sr-only"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span
        aria-hidden="true"
        className={cn(
          'grid size-8 shrink-0 place-items-center rounded-full border-2',
          checked ? 'border-n-accent bg-n-accent text-n-bg' : 'border-n-muted',
        )}
      >
        {checked && <Check className="size-5" strokeWidth={3} />}
      </span>
      <span className="text-n-lg font-bold">{label}</span>
    </label>
  )
}
