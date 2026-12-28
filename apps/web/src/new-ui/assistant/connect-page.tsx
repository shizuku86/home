import { useState } from 'react'

import {
  answerAssistant,
  connectRequestOf,
} from '#/lib/assistant/assistant-api'
import { authClient } from '#/lib/auth-client'
import { errorText } from '#/lib/error-text'
import { textOf } from '#/lib/text/text'
import assistantText from '#/text/assistant.gen'
import { NewButton } from '../new-button'

const say = textOf(assistantText)

const points = ['can', 'cannot', 'sent', 'end'] as const

/**
 * Opened by ChatGPT when the user connects it (docs/food-inbox.md): what
 * it will be able to do, and the user's answer, taken back to ChatGPT.
 */
export function ConnectPage() {
  const user = authClient.useSession().data?.user
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  // The frame shows this only to one signed in.
  if (!user) return null
  const answer = async (allowed: boolean) => {
    setBusy(true)
    setError('')
    try {
      window.location.assign(
        await answerAssistant(
          user.id,
          allowed,
          connectRequestOf(window.location.search),
        ),
      )
    } catch (cause) {
      setError(errorText(cause, say('failed')))
      setBusy(false)
    }
  }
  return (
    <section aria-labelledby="connect-chatgpt" className="px-4 py-6">
      <h2 id="connect-chatgpt" className="text-n-lg font-bold">
        {say('connect.title')}
      </h2>
      <p className="mt-2">{say('connect.as', { name: user.name })}</p>
      <ul className="mt-3 list-disc space-y-2 pl-5">
        {points.map((point) => (
          <li key={point}>{say(`connect.${point}`)}</li>
        ))}
      </ul>
      <p className="mt-3 text-n-sm text-n-muted">{say('connect.only-you')}</p>
      <div className="mt-6 flex flex-wrap gap-3">
        <NewButton disabled={busy} onClick={() => void answer(true)}>
          {say('connect.allow')}
        </NewButton>
        <NewButton
          look="secondary"
          disabled={busy}
          onClick={() => void answer(false)}
        >
          {say('connect.deny')}
        </NewButton>
      </div>
      <p role="alert" className="mt-3 min-h-5 text-n-sm text-n-danger">
        {error}
      </p>
    </section>
  )
}
