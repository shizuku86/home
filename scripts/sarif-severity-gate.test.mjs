import { describe, expect, it } from 'vitest'
import { blockingSarifResults } from './sarif-severity-gate.mjs'

const sarif = (level, severity) => ({
  runs: [
    {
      results: [
        {
          level,
          properties: { 'security-severity': severity },
          message: { text: 'test' },
        },
      ],
    },
  ],
})

describe('SARIF severity gate', () => {
  it('blocks errors and high security severity', () => {
    expect(blockingSarifResults(sarif('error', '1.0'))).toHaveLength(1)
    expect(blockingSarifResults(sarif('warning', '7.0'))).toHaveLength(1)
  })

  it('allows lower-severity informational results', () => {
    expect(blockingSarifResults(sarif('warning', '6.9'))).toHaveLength(0)
    expect(blockingSarifResults(sarif('note', undefined))).toHaveLength(0)
  })
})
