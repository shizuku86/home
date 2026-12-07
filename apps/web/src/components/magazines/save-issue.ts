import { booksFetch } from '#/lib/library-route'
import { issueRequest } from '#/lib/magazine-draft'
import type { IssueDraft, numbersOf } from '#/lib/magazine-draft'

/** What the page says when registering fails with `status` (0: no answer). */
export function messageOf(status: number) {
  if (status === 409) return 'この号はすでに登録されています。'
  if (status === 400) return '入力内容を確認してください。'
  return '登録に失敗しました。もう一度お試しください。'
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
