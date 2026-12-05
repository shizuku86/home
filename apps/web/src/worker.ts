import server from '@tanstack/react-start/server-entry'
import { createWebHandler } from './server/security'

export default {
  fetch: createWebHandler((request) => server.fetch(request), {
    // The Vite dev server adds inline scripts of its own, without a nonce.
    enforceCsp: !import.meta.env.DEV,
  }),
}
