import { apiJson } from '#/lib/api/api-request'
import type { ApiInit } from '#/lib/api/api-fetch'

// The devices' hold (制御, docs/device-control.md). See
// apps/api/src/control.ts.

/** Whether the devices are held, and since when (ms; 0: never set). */
export interface Control {
  controlled: boolean
  changedAt: number
}

function api(init: ApiInit = {}) {
  return apiJson<Control>('/control', init, {
    fallback: '制御の状態を読めませんでした。',
  })
}

export const fetchControl = () => api()

export const putControl = (user: string, controlled: boolean) =>
  api({ method: 'PUT', user, json: { controlled } })

/** Registers this device's push token (iOS) for the user. */
export const registerPushDevice = (user: string, token: string) =>
  apiJson<{ ok: true }>(
    '/control/devices',
    { method: 'PUT', user, json: { token } },
    { fallback: '通知の登録に失敗しました。' },
  )

/** 解除する on a covering screen: frees only the hold it covered for. */
export const releaseControl = (user: string, changedAt: number) =>
  api({
    method: 'PUT',
    user,
    json: { controlled: false, ifChangedAt: changedAt },
  })
