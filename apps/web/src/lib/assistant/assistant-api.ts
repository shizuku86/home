import { apiJson } from '#/lib/api/api-request'

import { textOf } from '../text/text'
import assistantText from '../../text/assistant.gen'

const say = textOf(assistantText)

// ChatGPT connected to the user's inbox (docs/food-inbox.md). See
// apps/api/src/assistant/connect-app.ts.

export interface AssistantState {
  /** Since when it is connected (ms); null when it is not. */
  connectedAt: number | null
  /** What ChatGPT is given to connect to. */
  url: string
}

export const fetchAssistant = () =>
  apiJson<AssistantState>('/assistant', {}, { fallback: say('failed') })

/** Ends the connection: ChatGPT can put nothing more in. */
export const disconnectAssistant = (user: string) =>
  apiJson<{ ok: true }>(
    '/assistant',
    { method: 'DELETE', user },
    { fallback: say('failed') },
  )

/** What ChatGPT opened the page with, as it is in the address. */
export function connectRequestOf(search: string) {
  const query = new URLSearchParams(search)
  const names = [
    'client_id',
    'redirect_uri',
    'response_type',
    'code_challenge',
    'code_challenge_method',
    'resource',
    'state',
  ] as const
  return Object.fromEntries(
    names.flatMap((name) => {
      const value = query.get(name)
      return value === null ? [] : [[name, value]]
    }),
  )
}

/** Answers ChatGPT's request: where the browser goes back to. */
export const answerAssistant = async (
  user: string,
  allowed: boolean,
  request: Record<string, string>,
) =>
  (
    await apiJson<{ redirect: string }>(
      '/assistant/answer',
      { method: 'POST', user, json: { allowed, request } },
      { messages: { 400: say('connect.invalid') }, fallback: say('failed') },
    )
  ).redirect
