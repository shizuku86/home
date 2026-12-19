import { passkeyClient } from '@better-auth/passkey/client'
import { createAuthClient } from 'better-auth/react'

/**
 * Where the pages reach the API. Deployed, nothing: the API answers on
 * this origin (src/worker.ts), so the session cookie stays with this host.
 * Only local development points at the API's own server (VITE_API_URL).
 */
export const apiOrigin: string = import.meta.env.VITE_API_URL ?? ''

export const authClient = createAuthClient({
  // Empty: the page's own origin.
  baseURL: apiOrigin || undefined,
  fetchOptions: {
    credentials: 'include',
  },
  plugins: [passkeyClient()],
})
