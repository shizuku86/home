import { cn } from '#/lib/utils'

const looks = {
  primary: 'bg-n-ink text-n-bg hover:opacity-85',
  secondary: 'border border-n-line hover:bg-n-surface',
}

/** The new UI's button: round ends, one look per role. */
export function NewButton({
  look = 'primary',
  className,
  ...props
}: React.ComponentProps<'button'> & { look?: keyof typeof looks }) {
  return (
    <button
      type="button"
      className={cn(
        'h-10 rounded-full px-5 text-[15px] font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-n-accent disabled:opacity-50',
        looks[look],
        className,
      )}
      {...props}
    />
  )
}
