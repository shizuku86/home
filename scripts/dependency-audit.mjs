import { summarizeAudit } from './dependency-audit-report.mjs'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

// Keep complete stdout/stderr, including registry errors; never interpret errors as zero findings.
const directory = resolve('security/dependency-audit')
mkdirSync(directory, { recursive: true })
const command = ['audit', '--json']
const result = {
  stdout: readFileSync(resolve(directory, 'audit-full.json'), 'utf8'),
  status: Number(
    readFileSync(resolve(directory, 'audit-exit-code.txt'), 'utf8').trim(),
  ),
}
const startedAt = readFileSync(
  resolve(directory, 'started-at.txt'),
  'utf8',
).trim()
const summary = summarizeAudit(result.stdout, result.status)
const report = {
  startedAt,
  command: ['pnpm', ...command],
  exitCode: result.status,
  lockfileSha256: createHash('sha256')
    .update(readFileSync('pnpm-lock.yaml'))
    .digest('hex'),
  ...summary,
}
writeFileSync(
  resolve(directory, 'result.json'),
  JSON.stringify(report, null, 2) + '\n',
)
console.log(JSON.stringify(report, null, 2))
process.exitCode = report.complete ? (result.status ?? 1) : 1
