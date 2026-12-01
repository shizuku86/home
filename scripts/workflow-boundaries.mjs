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

// Workflow-level env keys are indented 2 spaces and job-level env keys 6;
// step-level env keys are deeper.
const broadEnvKey = new RegExp(
  `^( {0,2}| {6})(${stepScopedSecrets.join('|')})\s*:`,
  'gm',
)

export function workflowBoundaryFailures(name, text) {
  const failures = []
  if (!/^permissions:/m.test(text))
    failures.push(`${name}: top-level permissions are required`)
  if (/permissions:\s*write-all/.test(text))
    failures.push(`${name}: write-all is forbidden`)
  if (/pull_request_target\s*:/.test(text))
    failures.push(`${name}: pull_request_target is forbidden`)
  for (const match of text.matchAll(broadEnvKey))
    failures.push(`${name}: ${match[2]} must be set in step-level env only`)
  return failures
}
