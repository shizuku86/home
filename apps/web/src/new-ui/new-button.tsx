import { newButtonLook } from './new-button-look'
import type { NewButtonLook } from './new-button-look'

/** The new UI's button: round ends, one look per role. */
export function NewButton({
  look = 'primary',
  className,
  ...props
}: React.ComponentProps<'button'> & { look?: NewButtonLook }) {
  return (
    <button
      type="button"
      className={newButtonLook(look, className)}
      {...props}
    />
  )
}
