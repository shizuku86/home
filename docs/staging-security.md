# Security testing staging

Active security tests must target only the isolated staging environment:

- Web: `https://home-staging.shizuku86.com`
- API: `https://api-staging.shizuku86.com`
- Worker names end in `-staging`.
- D1 database: `shizuku86-home-staging`; production data must never be copied into it.
- Account credentials and `BETTER_AUTH_SECRET` must differ from production.

Normal feature pull requests skip staging so that merging to `main` can deploy to
production without an extra wait. The `Staging gate` runs only for security remediation:

- branches named `security-*`;
- pull requests with the `security-staging` label;
- manual and reusable workflow runs.

Before every gated run, the workflow applies migrations, deletes all disposable staging
data, creates a staging-only account and fixture, then disables signup again. It deploys
both Workers, runs an authenticated browser test, and (for security pull requests) runs
authenticated ZAP scans. Production data is never used as a seed.

Configure these secrets in the GitHub `staging` environment first:

- `CLOUDFLARE_ACCOUNT_ID`
- `CLOUDFLARE_DEPLOY_API_TOKEN`
- `STAGING_AUTH_ALLOWED_EMAIL`
- `STAGING_AUTH_PASSWORD` (unique, randomly generated, staging only)
- `STAGING_BETTER_AUTH_SECRET` (at least 32 random bytes)

The Cloudflare token needs Workers Scripts edit, D1 edit, and Workers Routes edit for
`shizuku86.com`. Do not point scanners at production domains.
