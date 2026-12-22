import { NewFrame } from './new-frame'

/**
 * A page of the new UI's menu that is not made yet: its name and a line
 * on what will be there.
 */
export function NewComingPage({
  title,
  coming,
}: {
  title: string
  coming: string
}) {
  return (
    <NewFrame title={title}>
      <p className="px-4 py-12 text-center leading-[1.8] text-n-muted">
        {coming}
      </p>
    </NewFrame>
  )
}
