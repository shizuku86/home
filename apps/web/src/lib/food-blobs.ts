import { apiOrigin } from './auth-client'
import type { FoodBlobs } from './food/food-types'

// The encrypted photos of the meal and cooking records on the server
// (`/api/v1/blobs`), as `user`: another sign-in cannot write them.

const path = (id: string) =>
  `${apiOrigin}/api/v1/blobs/${encodeURIComponent(id)}`

export function foodBlobs(user: string): FoodBlobs {
  const send = (id: string, init: RequestInit) =>
    fetch(path(id), {
      credentials: 'include',
      cache: 'no-store',
      ...init,
      headers: { 'X-Expected-User': user, ...init.headers },
    })
  return {
    put: async (id, bytes) => {
      const response = await send(id, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: bytes as BodyInit,
      })
      if (!response.ok) throw new Error('Failed to send a photo')
    },
    get: async (id) => {
      // Never changes: the browser may keep it (the API says so).
      const response = await fetch(path(id), { credentials: 'include' })
      if (!response.ok) throw new Error('Failed to read a photo')
      return new Uint8Array(await response.arrayBuffer())
    },
    remove: async (id) => {
      const response = await send(id, { method: 'DELETE' })
      if (!response.ok) throw new Error('Failed to remove a photo')
    },
  }
}
