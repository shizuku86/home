import { describe, expect, it } from 'vitest'
import { summarizeAudit } from './dependency-audit-report.mjs'

const metadata = {
  vulnerabilities: { info: 0, low: 0, moderate: 0, high: 0, critical: 0 },
}

describe('dependency audit evidence', () => {
  it('accepts a complete zero report', () => {
    expect(
      summarizeAudit(JSON.stringify({ metadata, advisories: {} }), 0),
    ).toMatchObject({ complete: true, recordCount: 0, uniqueGhsaCount: 0 })
  })

  it.each(['{"advisories": {', '{"error":{"code":"EAI_AGAIN"}}', '{}'])(
    'does not turn an incomplete response into zero findings: %s',
    (stdout) => {
      expect(summarizeAudit(stdout, 1)).toMatchObject({
        complete: false,
        recordCount: null,
        uniqueGhsaCount: null,
      })
    },
  )

  it('preserves separate packages and paths for a shared GHSA', () => {
    const advisories = Object.fromEntries(
      ['start', 'server-core'].map((module, id) => [
        id,
        {
          id,
          module_name: module,
          github_advisory_id: 'GHSA-example',
          severity: 'critical',
          findings: [{ version: '1.0.0', paths: [`web>${module}`] }],
        },
      ]),
    )
    const result = summarizeAudit(
      JSON.stringify({
        metadata: {
          vulnerabilities: { ...metadata.vulnerabilities, critical: 2 },
        },
        advisories,
      }),
      1,
    )
    expect(result).toMatchObject({
      complete: true,
      recordCount: 2,
      uniqueGhsaCount: 1,
    })
    expect(result.records[1].findings[0].paths).toEqual(['web>server-core'])
  })
})
