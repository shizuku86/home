import { readdir, readFile } from 'node:fs/promises'
import { workflowBoundaryFailures } from './workflow-boundaries.mjs'

const workflowDirectory = new URL('../.github/workflows/', import.meta.url)
const failures = []
for (const name of await readdir(workflowDirectory)) {
  if (!name.endsWith('.yml') && !name.endsWith('.yaml')) continue
  const text = await readFile(new URL(name, workflowDirectory), 'utf8')
  failures.push(...workflowBoundaryFailures(name, text))
}

if (failures.length)
  throw new Error(`Security boundary check failed:\n- ${failures.join('\n- ')}`)
console.log('Security workflow boundaries are valid')
