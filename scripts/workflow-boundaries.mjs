import { parse } from 'yaml'

// Credentials that must never be visible to every step of a job: the
// Cloudflare token can reach every D1 database in the account, and the
// staging credentials sign in to staging; the App Store Connect key signs
// and sends the iOS app. They belong in the env of the
// steps that use them, not at workflow or job level where dependency
// installs, builds and third-party actions can read them.
export const stepScopedSecrets = [
  'CLOUDFLARE_API_TOKEN',
  'STAGING_AUTH_PASSWORD',
  'STAGING_BETTER_AUTH_SECRET',
  'BETTER_AUTH_SECRET',
  'APP_STORE_CONNECT_KEY',
  'APP_STORE_CONNECT_KEY_ID',
  'APP_STORE_CONNECT_ISSUER_ID',
]

const isObject = (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value)

// Workflow- and job-level env is visible to every step, so it may neither
// name a step-scoped secret nor read any secret under another name. An env
// that is not a plain mapping (for example an expression) cannot be checked.
function broadEnvFailures(name, where, env) {
  if (env === undefined || env === null) return []
  if (!isObject(env))
    return [`${name}: ${where} env must be a mapping so it can be checked`]
  const failures = []
  for (const [key, value] of Object.entries(env)) {
    if (stepScopedSecrets.includes(key.trim()))
      failures.push(`${name}: ${key.trim()} must be set in step-level env only`)
    // Expressions are case-insensitive, so `Secrets.X` reads a secret too.
    else if (/\bsecrets\b/i.test(String(value)))
      failures.push(
        `${name}: ${where} env ${key.trim()} reads a secret; pass secrets in step-level env only`,
      )
  }
  return failures
}

function triggers(on) {
  if (typeof on === 'string') return [on]
  if (Array.isArray(on)) return on
  if (isObject(on)) return Object.keys(on)
  return []
}

export function workflowBoundaryFailures(name, text) {
  let workflow
  try {
    workflow = parse(text)
  } catch (error) {
    return [`${name}: invalid YAML (${error.message.split('\n')[0]})`]
  }
  if (!isObject(workflow)) return [`${name}: not a workflow mapping`]

  const failures = []
  if (!('permissions' in workflow))
    failures.push(`${name}: top-level permissions are required`)
  const jobs = isObject(workflow.jobs) ? Object.entries(workflow.jobs) : []
  if (
    workflow.permissions === 'write-all' ||
    jobs.some(([, job]) => isObject(job) && job.permissions === 'write-all')
  )
    failures.push(`${name}: write-all is forbidden`)
  if (triggers(workflow.on).includes('pull_request_target'))
    failures.push(`${name}: pull_request_target is forbidden`)

  failures.push(...broadEnvFailures(name, 'workflow-level', workflow.env))
  for (const [id, job] of jobs)
    if (isObject(job))
      failures.push(...broadEnvFailures(name, `job ${id}`, job.env))
  return failures
}
