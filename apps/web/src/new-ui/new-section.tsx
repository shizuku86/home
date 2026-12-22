/** A part of a new UI page: a heading over its content, a line below. */
export function NewSection({
  heading,
  children,
}: {
  heading: string
  children: React.ReactNode
}) {
  return (
    <section className="border-b border-n-line py-6">
      <h3 className="mb-4 text-n-body font-bold">{heading}</h3>
      {children}
    </section>
  )
}
