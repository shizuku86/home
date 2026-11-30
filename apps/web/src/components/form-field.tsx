export function Field({
  as: Element = 'label',
  children,
  label,
  required,
  wide,
}: {
  /** Use `div` when the field contains several controls. */
  as?: 'label' | 'div'
  children: React.ReactNode
  label: string
  required?: boolean
  wide?: boolean
}) {
  return (
    <Element className={wide ? 'sm:col-span-2' : undefined}>
      <span className="mb-1.5 block text-sm font-medium">
        {label}
        {required ? ' *' : ''}
      </span>
      {children}
    </Element>
  )
}
