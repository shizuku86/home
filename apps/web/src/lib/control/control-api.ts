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
