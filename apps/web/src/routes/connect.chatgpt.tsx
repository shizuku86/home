import { createFileRoute } from '@tanstack/react-router'

import { ConnectPage } from '#/new-ui/assistant/connect-page'
import { NewFrame } from '#/new-ui/new-frame'

import { textOf } from '#/lib/text/text'
import assistantText from '#/text/assistant.gen'

const say = textOf(assistantText)

export const Route = createFileRoute('/connect/chatgpt')({
  head: () => ({ meta: [{ title: say('connect.page') }] }),
  component: Connect,
})

/** Where ChatGPT sends the user to allow it (docs/food-inbox.md). */
function Connect() {
  return (
    <NewFrame back="/settings" title={say('connect.page')}>
      <ConnectPage />
    </NewFrame>
  )
}
