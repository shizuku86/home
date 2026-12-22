import { NewFrame } from './new-frame'

/**
 * A page of the new UI's menu that is not made yet: its name and a line
 * on what will be there, and its own right column if it has one.
 */
export function NewComingPage({
  title,
  coming,
  aside,
}: {
  title: string
  coming: string
  aside?: React.ReactNode
}) {
  return (
    <NewFrame title={title} aside={aside}>
      <p className="px-4 py-12 text-center leading-[1.8] text-n-muted">
        {coming}
      </p>
    </NewFrame>
  )
}
