import { parse } from 'yaml'

// Credentials that must never be visible to every step of a job: the
// Cloudflare token can reach every D1 database in the account, and the
// staging credentials sign in to staging. They belong in the env of the
// steps that use them, not at workflow or job level where dependency
// installs, builds and third-party actions can read them.
export const stepScopedSecrets = [
  'CLOUDFLARE_API_TOKEN',
  'STAGING_AUTH_PASSWORD',
  'STAGING_BETTER_AUTH_SECRET',
  'BETTER_AUTH_SECRET',
]

const isObject = (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value)

// An env block is broad if it names a step-scoped secret, or if it is not a
// plain mapping (for example an expression), which cannot be checked.
function broadEnvFailures(name, where, env) {
  if (env === undefined || env === null) return []
  if (!isObject(env))
    return [`${name}: ${where} env must be a mapping so it can be checked`]
  return Object.keys(env)
    .filter((key) => stepScopedSecrets.includes(key.trim()))
    .map((key) => `${name}: ${key.trim()} must be set in step-level env only`)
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
