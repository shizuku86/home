import { describe, expect, it } from 'vitest'
import {
  stepScopedSecrets,
  workflowBoundaryFailures,
} from './workflow-boundaries.mjs'

const header = 'name: t\non:\n  push:\npermissions:\n  contents: read\n'
const failure = (key) => `w.yml: ${key} must be set in step-level env only`

describe('workflow boundaries', () => {
  it.each(stepScopedSecrets)('rejects %s in workflow-level env', (key) => {
    const text = `${header}env:\n  ${key}: \${{ secrets.X }}\njobs: {}\n`
    expect(workflowBoundaryFailures('w.yml', text)).toEqual([failure(key)])
  })

  it.each(stepScopedSecrets)('rejects %s in job-level env', (key) => {
    const text = `${header}jobs:\n  a:\n    runs-on: x\n    env:\n      ${key}: \${{ secrets.X }}\n    steps:\n      - run: 'true'\n`
    expect(workflowBoundaryFailures('w.yml', text)).toEqual([failure(key)])
  })

  it.each(stepScopedSecrets)('allows %s in step-level env', (key) => {
    const text = `${header}jobs:\n  a:\n    runs-on: x\n    steps:\n      - run: 'true'\n        env:\n          ${key}: \${{ secrets.X }}\n`
    expect(workflowBoundaryFailures('w.yml', text)).toEqual([])
  })

  it.each([
    [
      'an inline mapping',
      `${header}jobs:\n  a:\n    env: { CLOUDFLARE_API_TOKEN: x }\n`,
    ],
    [
      'a space before the colon',
      `${header}jobs:\n  a:\n    env:\n      CLOUDFLARE_API_TOKEN : x\n`,
    ],
    [
      'four-space indentation',
      'on:\n    push:\npermissions:\n    contents: read\nenv:\n    CLOUDFLARE_API_TOKEN: x\n',
    ],
    ['a quoted key', `${header}env:\n  "CLOUDFLARE_API_TOKEN": x\n`],
  ])('rejects the token written as %s', (_, text) => {
    expect(workflowBoundaryFailures('w.yml', text)).toEqual([
      failure('CLOUDFLARE_API_TOKEN'),
    ])
  })

  it.each([
    [
      'a block mapping',
      `${header}jobs:
  a:
    env:
      CF_TOKEN: \${{ secrets.CLOUDFLARE_DEPLOY_API_TOKEN }}
`,
      'job a',
    ],
    [
      'an inline mapping',
      `${header}jobs:
  a:
    env: { CF_TOKEN: '\${{ secrets.STAGING_AUTH_PASSWORD }}' }
`,
      'job a',
    ],
    [
      'index syntax at workflow level',
      `${header}env:
  X: \${{ secrets['STAGING_BETTER_AUTH_SECRET'] }}
`,
      'workflow-level',
    ],
    [
      'different letter case',
      `${header}env:
  X: \${{ Secrets.X }}
`,
      'workflow-level',
    ],
    [
      'upper case inside a function',
      `${header}env:
  X: \${{ toJSON(SECRETS) }}
`,
      'workflow-level',
    ],
    [
      'every secret as JSON',
      `${header}env:
  X: \${{ toJSON(secrets) }}
`,
      'workflow-level',
    ],
  ])('rejects a secret under another name in %s', (_, text, where) => {
    expect(workflowBoundaryFailures('w.yml', text)).toEqual([
      `w.yml: ${where} env ${where === 'workflow-level' ? 'X' : 'CF_TOKEN'} reads a secret; pass secrets in step-level env only`,
    ])
  })

  it('allows non-secret values in job-level env', () => {
    const text = `${header}jobs:
  a:
    env:
      ORIGIN: https://example.com
      SHA: \${{ github.sha }}
`
    expect(workflowBoundaryFailures('w.yml', text)).toEqual([])
  })

  it('rejects job-level env that is an expression', () => {
    const text = `${header}jobs:\n  a:\n    env: \${{ fromJSON(secrets.ALL) }}\n`
    expect(workflowBoundaryFailures('w.yml', text)).toEqual([
      'w.yml: job a env must be a mapping so it can be checked',
    ])
  })

  it('keeps the existing rules', () => {
    expect(
      workflowBoundaryFailures(
        'w.yml',
        'on:\n  pull_request_target:\npermissions: write-all\n',
      ),
    ).toEqual([
      'w.yml: write-all is forbidden',
      'w.yml: pull_request_target is forbidden',
    ])
    expect(
      workflowBoundaryFailures('w.yml', 'on: [push, pull_request_target]\n'),
    ).toEqual([
      'w.yml: top-level permissions are required',
      'w.yml: pull_request_target is forbidden',
    ])
    expect(
      workflowBoundaryFailures(
        'w.yml',
        `${header}jobs:\n  a:\n    permissions: write-all\n`,
      ),
    ).toEqual(['w.yml: write-all is forbidden'])
  })

  it('rejects invalid YAML', () => {
    expect(workflowBoundaryFailures('w.yml', 'on: [\n')[0]).toMatch(
      /^w\.yml: invalid YAML/,
    )
  })
})
