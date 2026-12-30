import { apiJson } from '#/lib/api/api-request'
import type { ApiInit } from '#/lib/api/api-fetch'

import { textOf } from '../text/text'
import controlText from '../../text/control.gen'

const say = textOf(controlText)
// The devices' hold (制御, docs/device-control.md). See
// apps/api/src/control.ts.

/** Whether the devices are held, and since when (ms; 0: never set). */
export interface Control {
  controlled: boolean
  changedAt: number
}

function api(init: ApiInit = {}) {
  return apiJson<Control>('/control', init, {
    fallback: say('control-api.fallback'),
  })
}

export const fetchControl = () => api()

export const putControl = (user: string, controlled: boolean) =>
  api({ method: 'PUT', user, json: { controlled } })

/**
 * Holds the devices only if nothing was pressed since `changedAt` was
 * read; `made` says whether it did.
 */
export const holdControlIf = (user: string, changedAt: number) =>
  apiJson<Control & { made?: boolean }>(
    '/control',
    {
      method: 'PUT',
      user,
      json: { controlled: true, ifChangedAt: changedAt },
    },
    { fallback: say('control-api.fallback') },
  )

/** Registers this device's push token (iOS) for the user. */
export const registerPushDevice = (user: string, token: string) =>
  apiJson<{ ok: true }>(
    '/control/devices',
    { method: 'PUT', user, json: { token } },
    { fallback: say('control-api.fallback-2') },
  )

/**
 * Passes おやすみ (asleep) or おはよう on to the user's iPhones and iPads,
 * which shield or free themselves for the night (docs/device-control.md
 * 5). `at` is the time the press recorded (ms). The server keeps nothing.
 */
export const relaySleep = (user: string, asleep: boolean, at: number) =>
  apiJson<{ ok: true }>(
    '/control/sleep',
    { method: 'PUT', user, json: { asleep, at } },
    { fallback: say('control-api.fallback-2') },
  )

/** 解除する on a covering screen: frees only the hold it covered for. */
export const releaseControl = (user: string, changedAt: number) =>
  api({
    method: 'PUT',
    user,
    json: { controlled: false, ifChangedAt: changedAt },
  })
