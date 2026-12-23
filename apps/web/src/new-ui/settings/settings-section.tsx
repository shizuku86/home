/** A part of a setting: its name, what it is for, and what changes it. */
export function SettingsSection({
  title,
  lead,
  children,
}: {
  title: string
  lead?: React.ReactNode
  children?: React.ReactNode
}) {
  return (
    <section aria-label={title} className="border-b border-n-line px-4 py-4">
      <h3 className="text-n-lg font-bold">{title}</h3>
      {lead && <p className="mt-1 text-n-sm text-n-muted">{lead}</p>}
      {children}
    </section>
  )
}
