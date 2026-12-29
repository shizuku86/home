/** A timer of the home's right column, under its clock. */
export function TimerCard({
  title,
  today,
  children,
}: {
  title: string
  /** What the day comes to; none until it is read. */
  today?: string
  children: React.ReactNode
}) {
  return (
    <section aria-label={title} className="rounded-2xl bg-n-surface px-5 py-4">
      <div className="mb-3 flex min-h-6 items-baseline justify-between gap-3">
        <h2 className="text-n-lg font-bold">{title}</h2>
        <p className="text-n-sm text-n-muted">{today}</p>
      </div>
      {children}
    </section>
  )
}
