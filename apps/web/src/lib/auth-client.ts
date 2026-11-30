import { passkeyClient } from '@better-auth/passkey/client'
import { createAuthClient } from 'better-auth/react'

export const apiOrigin =
  import.meta.env.VITE_API_URL ?? 'https://api.shizuku86.com'

export const authClient = createAuthClient({
  baseURL: apiOrigin,
  fetchOptions: {
    credentials: 'include',
  },
  plugins: [passkeyClient()],
})
