import { createRouter as createTanStackRouter } from '@tanstack/react-router'
import { createIsomorphicFn } from '@tanstack/react-start'
import { getRequestHeader } from '@tanstack/react-start/server'
import { routeTree } from './routeTree.gen'
import { AppError } from './components/app-error'
import { cspNonceHeader } from './csp-nonce-header'

/**
 * The nonce of this response's scripts, set by the Worker (worker.ts). In
 * the browser the router reads it back from the page's `csp-nonce` meta.
 */
const cspNonce = createIsomorphicFn()
  .server(() => getRequestHeader(cspNonceHeader) || undefined)
  .client(() => undefined)

export function getRouter() {
  const router = createTanStackRouter({
    routeTree,
    scrollRestoration: true,
    defaultPreload: 'intent',
    defaultPreloadStaleTime: 0,
    defaultErrorComponent: AppError,
    ssr: { nonce: cspNonce() },
  })

  return router
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof getRouter>
  }
}
