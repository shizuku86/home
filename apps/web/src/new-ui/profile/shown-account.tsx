import { useShownAccount } from '../use-shown-account'

import { textOf } from '#/lib/text/text'
import newProfileText from '#/text/new-profile.gen'

const say = textOf(newProfileText)

/** The name of the account acted as, for the top of its pages. */
export function ShownName() {
  return useShownAccount()?.name
}

/** Its ID under the name; the line is kept while it is read. */
export function ShownHandle() {
  const persona = useShownAccount()?.persona
  return (
    <span className={persona ? undefined : 'invisible'}>
      {say('handle', { handle: persona?.handle ?? 'id' })}
    </span>
  )
}
