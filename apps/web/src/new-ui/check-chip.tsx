import { Check } from 'lucide-react'

import { cn } from '#/lib/utils'

/** A checkbox as a round chip: filled, with a check mark, while chosen. */
export function CheckChip({
  checked,
  onChange,
  children,
}: {
  checked: boolean
  onChange: (checked: boolean) => void
  children: React.ReactNode
}) {
  return (
    <label
      className={cn(
        'flex h-8 cursor-pointer items-center gap-1 rounded-full border px-3 text-n-sm has-[:disabled]:cursor-default has-[:disabled]:opacity-50 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-n-accent',
        checked
          ? 'border-n-ink bg-n-ink text-n-bg'
          : 'border-n-line hover:bg-n-surface',
      )}
    >
      <input
        type="checkbox"
        className="sr-only"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      {checked && <Check aria-hidden="true" className="size-3.5" />}
      {children}
    </label>
  )
}
