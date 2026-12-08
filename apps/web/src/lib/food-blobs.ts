import { apiFetch } from './api/api-fetch'
import type { FoodBlobs } from './food/food-types'

// The encrypted photos of the meal and cooking records on the server
// (`/api/v1/blobs`), as `user`: another sign-in cannot write them.

const path = (id: string) => `/blobs/${encodeURIComponent(id)}`

export function foodBlobs(user: string): FoodBlobs {
  return {
    put: async (id, bytes) => {
      const response = await apiFetch(path(id), {
        method: 'PUT',
        user,
        body: bytes,
        contentType: 'application/octet-stream',
      })
      if (!response.ok) throw new Error('Failed to send a photo')
    },
    get: async (id) => {
      // Never changes: the browser may keep it (the API says so).
      const response = await apiFetch(path(id), { cache: 'default' })
      if (!response.ok) throw new Error('Failed to read a photo')
      return new Uint8Array(await response.arrayBuffer())
    },
    remove: async (id) => {
      const response = await apiFetch(path(id), { method: 'DELETE', user })
      if (!response.ok) throw new Error('Failed to remove a photo')
    },
  }
}
