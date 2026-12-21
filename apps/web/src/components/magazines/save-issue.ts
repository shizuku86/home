import { booksFetch } from '#/lib/library-route'
import { issueRequest } from '#/lib/magazine-draft'
import type { IssueDraft, numbersOf } from '#/lib/magazine-draft'

import { textOf } from '#/lib/text/text'
import magazinesText from '#/text/magazines.gen'

const say = textOf(magazinesText)
/** What the page says when registering fails with `status` (0: no answer). */
export function messageOf(status: number) {
  if (status === 409) return say('save-issue.message')
  if (status === 400) return say('save-issue.message-2')
  return say('save-issue.message-3')
}

/** Registers the issue; refused with the words the page shows. */
export async function saveIssue(
  draft: IssueDraft,
  numbers: NonNullable<ReturnType<typeof numbersOf>>,
) {
  const response = await booksFetch('', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(issueRequest(draft, numbers)),
  })
  if (!response.ok) throw new Error(messageOf(response.status))
}
