import server from '@tanstack/react-start/server-entry'
import { handoffOf } from './server/handoff'
import type { Handoff } from './server/handoff'
import { createWebHandler, httpsRedirect } from './server/security'
import type { WebEnvironment } from './server/security'

interface OtherWorker {
  fetch: (request: Request) => Promise<Response>
}

/**
 * The other Workers, reached inside Cloudflare. Staging has no admin
 * site, so the binding may be missing.
 */
type Environment = WebEnvironment & Partial<Record<Handoff, OtherWorker>>

const web = createWebHandler((request) => server.fetch(request), {
  // The Vite dev server adds inline scripts of its own, without a nonce.
  enforceCsp: !import.meta.env.DEV,
})

export default {
  fetch(request: Request, env: Environment) {
    const handoff = handoffOf(new URL(request.url).pathname)
    if (!handoff) return web(request, env)
    // The other Worker answers with headers of its own: the page's policy
    // is not put on its answers.
    const worker = env[handoff]
    return (
      httpsRedirect(request) ??
      worker?.fetch(request) ??
      new Response('Not Found', { status: 404 })
    )
  },
}
