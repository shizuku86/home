# Web security headers

## Scope and delivery

Both `apps/web/wrangler.jsonc` and `apps/web/wrangler.staging.jsonc` use
`src/worker.ts`. Previously they used the default TanStack Start server entry with
no Web response header policy. The API separately uses Hono `secureHeaders()`;
its authentication/CORS behavior is unchanged by this Web change.

The Web Worker runs before static assets (`assets.run_worker_first: true`), fetches
assets through the `ASSETS` binding, and falls back to Start on asset 404s. This
ensures pages, auth UI, redirects, missing pages, JS and CSS all receive the same
headers. Status, streaming body, cookies, cache headers and asset MIME types are
preserved. All asset requests now invoke the Worker, which affects invocation usage.

Cloudflare documents this requirement for Worker-served responses:
https://developers.cloudflare.com/workers/static-assets/headers/
https://developers.cloudflare.com/workers/static-assets/binding/

## Transport and enforced policy

- HSTS: `max-age=31536000` only when the request URL is HTTPS. Neither
  `includeSubDomains` nor `preload` is enabled, so unrelated subdomains are excluded.
- HTTP requests for the exact production/staging Web hostnames receive a same-host
  HTTPS 308 before assets or SSR are called. Path and query are preserved and 308
  preserves methods. Forwarded headers do not control transport decisions.
  Local HTTP remains available without HSTS.
- `X-Frame-Options: DENY` and the CSP's `frame-ancestors 'none'` prevent framing.
- `X-Content-Type-Options: nosniff` and
  `Referrer-Policy: strict-origin-when-cross-origin` apply to every response.
- Permissions Policy disables unused microphone, geolocation, payment and USB.
  Same-origin camera access for ISBN scanning and WebAuthn credential operations
  remain enabled. API responses do not control the document's Permissions Policy.

Cloudflare terminates TLS, so this policy uses the incoming Worker request URL,
not `X-Forwarded-Proto`. Cloudflare zone settings and responses generated before
the Worker (edge redirects, WAF challenges, platform failures) are outside this
repository. No live environment or zone configuration was inspected or changed.

## Content Security Policy

`apps/web/src/server/security.ts` sends an enforcing **Content-Security-Policy**.
The encryption keys live in the page, so an injected script must not run:

- `script-src 'self' 'wasm-unsafe-eval' 'nonce-…'`: no `'unsafe-inline'`. The
  Worker makes a fresh 128-bit nonce for every page it renders and hands it to
  Start in the `x-shizuku86-csp-nonce` request header (always replacing one sent
  by the browser). `router.tsx` reads it on the server and passes it as
  `ssr.nonce`, so the router puts it on every script it writes (hydration,
  streamed data, `ScriptOnce`) and on the `csp-nonce` meta it reads back in the
  browser. `'wasm-unsafe-eval'` lets libsodium (packages/e2ee) compile its
  WebAssembly; it does not allow JavaScript `eval`.
- `style-src 'self' 'unsafe-inline'`: React `style` attributes need it, and a
  nonce there would switch `'unsafe-inline'` off. Styles cannot run scripts.
- `img-src 'self' data: blob: https:` for book covers from other sites, and
  `blob:` for encrypted photos, which the page decrypts and shows from memory;
  `connect-src` is this origin, where the API answers under `/api`, and the
  API and Vite servers of local development.
- `frame-src https://www.youtube-nocookie.com`: the only frame is YouTube's
  privacy-enhanced player, for the morning routine's videos. It is added only
  when the user presses play, and runs in its own origin.
- `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`,
  `frame-ancestors 'none'`.

Files from `ASSETS` and redirects get the same policy without a nonce. Under the
Vite dev server (`import.meta.env.DEV`) the policy is only reported, since Vite
adds inline scripts without the nonce. No report collector is configured.

If Cloudflare zone features that inject scripts (Rocket Loader, email
obfuscation, Web Analytics auto-injection) are turned on, they will be blocked;
keep them off for these hostnames.

Repository checks cover headers, routing through assets/SSR, HTTPS redirects,
local HTTP, cookie/cache/MIME preservation and both environment configurations.
They do not substitute for browser authentication checks with staging credentials.
