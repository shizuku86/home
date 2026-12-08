// Type-checks the E2E tests (tsconfig.json at the root). The tests run the
// API's own code in the browser's world (DOM types), so its files come into
// the check too, and there Workers' and the DOM's types clash (Response,
// ReadableStream). Those files are checked by their own projects, with the
// types they run with: only errors in the tests and the root configs count.
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

/** A line of `tsc --pretty false` that starts an error: its file, if any. */
const errorLine = /^(?:(.+?)\(\d+,\d+\): )?error TS\d+:/

/** Checked by their own projects (apps/*, packages/*), not here. */
const elsewhere = /^(?:apps|packages)\//

/**
 * The errors of `output` that are the tests' own, each with the lines that
 * explain it. An error with no file (a bad option) always counts.
 */
export function ownErrors(output) {
  const errors = []
  let current
  for (const line of output.split(/\r?\n/)) {
    const match = errorLine.exec(line)
    if (match) {
      const file = match[1]?.replace(/\\/g, '/')
      current = file && elsewhere.test(file) ? undefined : [line]
      if (current) errors.push(current)
    } else if (current && line.startsWith(' ')) current.push(line)
    else current = undefined
  }
  return errors.map((lines) => lines.join('\n'))
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const tsc = createRequire(import.meta.url).resolve('typescript/bin/tsc')
  const result = spawnSync(
    process.execPath,
    [tsc, '--noEmit', '-p', 'tsconfig.json', '--pretty', 'false'],
    { encoding: 'utf8' },
  )
  if (result.error) throw result.error
  const errors = ownErrors(`${result.stdout}\n${result.stderr}`)
  for (const error of errors) console.error(error)
  if (errors.length) {
    console.error(`E2E type check: ${errors.length} error(s).`)
    process.exit(1)
  }
  console.log('E2E type check: no errors.')
}
