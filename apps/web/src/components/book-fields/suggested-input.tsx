import { useId } from 'react'

import { inputClassName } from '#/components/auth-card'

/** A text box that offers `suggestions` (names already used) as it is typed in. */
export function SuggestedInput({
  suggestions,
  className = inputClassName,
  ...input
}: React.ComponentProps<'input'> & { suggestions: readonly string[] }) {
  const listId = useId()
  return (
    <>
      <input className={className} list={listId} {...input} />
      <datalist id={listId}>
        {suggestions.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
    </>
  )
}
