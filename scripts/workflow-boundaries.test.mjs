import { describe, expect, it } from 'vitest'
import {
  stepScopedSecrets,
  workflowBoundaryFailures,
} from './workflow-boundaries.mjs'

const header = 'name: t\non:\n  push:\npermissions:\n  contents: read\n'

describe('workflow boundaries', () => {
  it.each(stepScopedSecrets)('rejects %s in workflow-level env', (key) => {
    const text = `${header}env:\n  ${key}: \${{ secrets.X }}\njobs: {}\n`
    expect(workflowBoundaryFailures('w.yml', text)).toEqual([
      `w.yml: ${key} must be set in step-level env only`,
    ])
  })

  it.each(stepScopedSecrets)('rejects %s in job-level env', (key) => {
    const text = `${header}jobs:\n  a:\n    runs-on: x\n    env:\n      ${key}: \${{ secrets.X }}\n    steps:\n      - run: 'true'\n`
    expect(workflowBoundaryFailures('w.yml', text)).toEqual([
      `w.yml: ${key} must be set in step-level env only`,
    ])
  })

  it.each(stepScopedSecrets)('allows %s in step-level env', (key) => {
    const text = `${header}jobs:\n  a:\n    runs-on: x\n    steps:\n      - run: 'true'\n        env:\n          ${key}: \${{ secrets.X }}\n`
    expect(workflowBoundaryFailures('w.yml', text)).toEqual([])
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
      workflowBoundaryFailures('w.yml', 'on:\n  push:\njobs: {}\n'),
    ).toEqual(['w.yml: top-level permissions are required'])
  })
})
