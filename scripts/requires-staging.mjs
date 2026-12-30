import process from 'node:process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * Changes that must be deployed to staging first: migrations are applied there
 * before production, and an authenticated browser test runs (about 1.5 min).
 */
const sensitivePaths = [
  /^\.github\/workflows\//,
  /^apps\/api\/migrations\//,
  /^apps\/api\/src\/auth\.ts$/,
  /^apps\/api\/src\/(?:index|worker)\.ts$/,
  /^apps\/api\/wrangler(?:\.[^/]+)?\.jsonc$/,
  /^apps\/web\/src\/lib\/auth-client\.ts$/,
  /^apps\/web\/src\/server\//,
  /^apps\/web\/wrangler(?:\.[^/]+)?\.jsonc$/,
  /^scripts\/(?:render-staging-config|reset-staging|staging-session)\./,
  // This decision itself.
  /^scripts\/requires-staging\.mjs$/,
]

/**
 * Changes that also need the ZAP scans (about 19 min): authentication, the
 * API's CORS/origin middleware and routing, and the web server's security
 * headers and server functions. Migrations, cron triggers, and other workflow
 * changes do not alter what an attacker can reach, so they skip ZAP.
 *
 * Anything that decides whether or how ZAP runs is included too, so weakening
 * the scan always goes through the scan.
 */
const attackSurfacePaths = [
  /^apps\/api\/src\/auth\.ts$/,
  /^apps\/api\/src\/(?:index|worker)\.ts$/,
  /^apps\/web\/src\/lib\/auth-client\.ts$/,
  /^apps\/web\/src\/server\//,
  /^security\/zap-exceptions\.json$/,
  /^scripts\/zap-severity-gate\.mjs$/,
  /^scripts\/requires-staging\.mjs$/,
  /^\.github\/workflows\/deploy-staging\.yml$/,
]

const matchesAny = (paths, patterns) =>
  paths.some((file) => patterns.some((pattern) => pattern.test(file)))

export function requiresStaging(paths) {
  return matchesAny(paths, sensitivePaths)
}

export function requiresZap(paths) {
  return matchesAny(paths, attackSurfacePaths)
}

if (
  process.argv[1] &&
  fileURLToPath(import.meta.url) === path.resolve(process.argv[1])
) {
  const args = process.argv.slice(2)
  const zap = args[0] === '--zap'
  const paths = zap ? args.slice(1) : args
  const result = zap ? requiresZap(paths) : requiresStaging(paths)
  process.stdout.write(result ? 'true' : 'false')
}
