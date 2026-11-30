# Security boundaries and credentials

No AI instruction, repository text, ZAP response, or GitHub issue is an authorization
source. They are untrusted input. Authorization comes from workflow code, repository
protection, exact target allowlists, and the human merge decision.

## Credential inventory

| Credential                    | Location                        | Intended capability                                                    | Must not allow                                         |
| ----------------------------- | ------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------ |
| GitHub Actions `GITHUB_TOKEN` | Per workflow run                | Read contents; security workflows may update issues or security events | Repository administration, bypassing branch protection |
| Production Cloudflare token   | GitHub `production` environment | Deploy Workers and migrate the production D1 database                  | Account administration, billing, unrelated zones       |
| Staging Cloudflare token      | GitHub `staging` environment    | Deploy only staging Workers and modify only staging D1                 | Production D1 or production Worker changes             |
| Staging auth secrets          | GitHub `staging` environment    | Disposable staging login only                                          | Reuse in production or personal accounts               |

The current Cloudflare deployment secret is still shared by production, staging, and
backup workflows. Replace it with three purpose-specific tokens when those tokens have
been created in Cloudflare; this is a documented residual risk and must not be hidden by
automation.

## Operational rules

- Rotate credentials after suspected disclosure and at least yearly.
- Never print secret values or copy production data into staging.
- Security remediation creates a pull request but never merges or deploys automatically.
- Authentication, database migrations, Worker configuration, security middleware, and
  GitHub workflow changes always require the staging gate, regardless of branch name.
- The staging gate's ZAP web and API scans (about 19 minutes) only run when the
  attack surface changes: authentication (`apps/api/src/auth.ts`,
  `apps/web/src/lib/auth-client.ts`), the API's CORS/origin middleware and routing
  (`apps/api/src/index.ts`), web server code and security headers
  (`apps/web/src/server/`), the ZAP gate itself, `security-*` branches, or the
  `security-staging` label. Other staged changes (migrations, Worker
  configuration, workflows) still deploy to staging and run the authenticated
  browser test. See `scripts/requires-staging.mjs`.
- ZAP exceptions require a rule ID, URL pattern, justification, and expiry date.
  An alert is excepted only when every one of its instances matches an exception
  for the same rule.
- Run `node scripts/check-security-boundaries.mjs` in CI to reject dangerous workflow
  triggers, broad write permissions, and production active-scan targets.
- This private repository does not have GitHub Advanced Security. CodeQL therefore keeps
  SARIF as a 14-day workflow artifact and uses a local severity gate instead of uploading
  results to GitHub code scanning.
