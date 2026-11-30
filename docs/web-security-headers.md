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
- `X-Frame-Options: DENY` prevents framing immediately. The CSP framing directive
  remains report-only until the full CSP is ready to enforce.
- `X-Content-Type-Options: nosniff` and
  `Referrer-Policy: strict-origin-when-cross-origin` apply to every response.
- Permissions Policy disables unused microphone, geolocation, payment and USB.
  Same-origin camera access for ISBN scanning and WebAuthn credential operations
  remain enabled. API responses do not control the document's Permissions Policy.

Cloudflare terminates TLS, so this policy uses the incoming Worker request URL,
not `X-Forwarded-Proto`. Cloudflare zone settings and responses generated before
the Worker (edge redirects, WAF challenges, platform failures) are outside this
repository. No live environment or zone configuration was inspected or changed.

## CSP rollout

`apps/web/src/server/security.ts` defines **Content-Security-Policy-Report-Only**.
There is deliberately no enforcing CSP header yet. The initial policy accommodates
Start inline hydration/styles, production and staging API connections, HTTPS book
cover images, and local development. Inline scripts are temporarily allowed;
nonce/hash-based tightening requires a separate SSR integration review.
External book links are navigation and do not require script/connect allowances.

No report collector is configured: violations are visible in browser DevTools;
there is no report endpoint that might collect sensitive URLs or user data.
Report-Only findings may continue to appear in ZAP until enforcement is approved.

After a separately authorized staging deployment:

1. Check the response headers on `/`, `/login`, protected pages, 404s and emitted
   JS/CSS URLs using GET and HEAD, and check HTTP 308 targets and HTTPS-only HSTS.
2. Exercise password login/logout, Passkey login/registration, authenticated API
   calls, ISBN camera scanning, book covers and direct page navigation in a browser.
   Review DevTools CSP violations, including any Cloudflare-injected resources.
3. Add only necessary origins, introduce nonces/hashes as appropriate, then rerun
   staging ZAP and browser checks. An absence of reports without a collector is
   not proof of compatibility.
4. Move reviewed directives to an enforcing CSP in a separate change; retain a
   tighter Report-Only policy for further iterations. Verify staging before
   authorizing the corresponding production rollout.

Repository checks cover headers, routing through assets/SSR, HTTPS redirects,
local HTTP, cookie/cache/MIME preservation and both environment configurations.
They do not substitute for browser authentication checks with staging credentials.
No deployment is part of this change.
