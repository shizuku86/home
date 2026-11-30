import { readFile } from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

export function blockingSarifResults(sarif) {
  return (sarif.runs ?? []).flatMap((run) =>
    (run.results ?? []).filter((result) => {
      const severity = Number.parseFloat(
        String(
          result.properties?.['security-severity'] ??
            result.properties?.securitySeverity ??
            '',
        ),
      )
      return (
        result.level === 'error' || (Number.isFinite(severity) && severity >= 7)
      )
    }),
  )
}

async function main() {
  if (process.argv.length < 3)
    throw new Error('At least one SARIF report is required')
  const blocked = []
  for (const reportPath of process.argv.slice(2)) {
    const sarif = JSON.parse(await readFile(reportPath, 'utf8'))
    blocked.push(...blockingSarifResults(sarif))
  }
  for (const result of blocked) {
    console.error(
      `BLOCK: ${result.ruleId ?? 'CodeQL finding'}: ${result.message?.text ?? ''}`,
    )
  }
  if (blocked.length)
    throw new Error(
      `${blocked.length} high-severity CodeQL finding(s) block this change`,
    )
  console.log('No high-severity CodeQL findings')
}

if (
  process.argv[1] &&
  fileURLToPath(import.meta.url) === path.resolve(process.argv[1])
)
  await main()
