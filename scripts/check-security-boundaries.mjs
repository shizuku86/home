import { readdir, readFile } from 'node:fs/promises'

const workflowDirectory = new URL('../.github/workflows/', import.meta.url)
const failures = []
for (const name of await readdir(workflowDirectory)) {
  if (!name.endsWith('.yml') && !name.endsWith('.yaml')) continue
  const text = await readFile(new URL(name, workflowDirectory), 'utf8')
  if (!/^permissions:/m.test(text))
    failures.push(`${name}: top-level permissions are required`)
  if (/permissions:\s*write-all/.test(text))
    failures.push(`${name}: write-all is forbidden`)
  if (/pull_request_target\s*:/.test(text))
    failures.push(`${name}: pull_request_target is forbidden`)
  // Secrets that reach Cloudflare must be scoped to the steps that call it,
  // not set in workflow- or job-level env where every step (dependency
  // installs, builds, third-party actions) can read them.
  if (/^( {0,2}| {6})CLOUDFLARE_API_TOKEN\s*:/m.test(text))
    failures.push(
      `${name}: CLOUDFLARE_API_TOKEN must be set in step-level env only`,
    )
}

if (failures.length)
  throw new Error(`Security boundary check failed:\n- ${failures.join('\n- ')}`)
console.log('Security workflow boundaries are valid')
