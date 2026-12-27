import { apiJson } from '#/lib/api/api-request'

import { textOf } from '../text/text'
import mealsText from '../../text/meals.gen'

const say = textOf(mealsText)

// The write-only key ChatGPT puts foods in with (docs/food-inbox.md). See
// apps/api/src/inbox/inbox-app.ts.

const failure = () => ({ fallback: say('inbox-token.failed') })

/** When the key in use was made (ms); null without one. */
export const fetchInboxToken = async () =>
  (await apiJson<{ createdAt: number | null }>('/inbox/token', {}, failure()))
    .createdAt

/** Makes a new key, shown this once; the one before stops working. */
export const makeInboxToken = (user: string) =>
  apiJson<{ token: string; createdAt: number }>(
    '/inbox/token',
    { method: 'PUT', user },
    failure(),
  )

/** Gives the key up: nothing more can be put in. */
export const dropInboxToken = (user: string) =>
  apiJson<{ ok: true }>('/inbox/token', { method: 'DELETE', user }, failure())

/** Where a GPT imports the way in from. */
export const inboxSchemaUrl = () =>
  `${window.location.origin}/api/v1/drop/openapi.json`
