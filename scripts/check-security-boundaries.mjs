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
}

if (failures.length)
  throw new Error(`Security boundary check failed:\n- ${failures.join('\n- ')}`)
console.log('Security workflow boundaries are valid')
