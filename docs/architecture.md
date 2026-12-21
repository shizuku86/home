# Architecture

## Decisions

- The first client is an online-only web application.
- A future iOS and iPadOS client will be a Swift app that opens the web app and restricts the device at night with Screen Time; it is distributed with TestFlight (docs/ios-app-design.md).
- Web and iOS clients communicate through the same versioned HTTP API.
- The API uses REST and publishes an OpenAPI 3.1 document.
- Cloudflare Workers hosts the web application, API, and canonical-domain redirect.
- Cloudflare D1 is the system of record; Drizzle ORM manages access and migrations.
- Better Auth provides a closed, allowlisted single-user account with password and Passkey login.
- Cloudflare R2 (private bucket `MEDIA`) stores images such as meal photos; the API serves them to their owner only.

## Production topology

```text
home.shizuku86.com ── web Worker (TanStack Start) ─┬── /api/*  ── API Worker ── D1
                                                   └── /admin  ── admin Worker
api.shizuku86.com ── API Worker (no sign-in there; no session cookie reaches it)
admin.shizuku86.com ── 308 ── home.shizuku86.com/admin

shizuku86.com ── redirect Worker: /.well-known/apple-app-site-association (the iOS app's passkeys),
                 everything else 308 ── home.shizuku86.com
sizuku86.com ── 308 redirect ── shizuku86.com
```

The API boundary is independent of TanStack Start so that native clients can use it and
the public-facing services can move to a different runtime later.

## Authentication

Passkeys are an alternative login method rather than a mandatory second factor. The
initial account is provisioned without public registration, and Passkeys are registered
after the first password login. Multiple Passkeys should be supported for recovery.

Production WebAuthn configuration will use:

- Origin: `https://home.shizuku86.com`
- API base URL: `https://home.shizuku86.com` (the web Worker hands `/api/*` to the API Worker)
- Session cookies: `__Host-better-auth.*`, kept by `home.shizuku86.com` alone (no `Domain`),
  so no other subdomain of `shizuku86.com` can read or overwrite them. Until 2026-12 they were
  `__Secure-better-auth.*` on `Domain=shizuku86.com`; the API drops those left-over cookies.
- Relying Party ID: `shizuku86.com`

Secrets are stored in Cloudflare and GitHub Environments, never in the repository.
