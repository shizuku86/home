export function summarizeAudit(stdout, status) {
  let audit
  let parseError
  try {
    audit = JSON.parse(stdout)
  } catch (error) {
    parseError = error.message
  }
  const counts = audit?.metadata?.vulnerabilities
  const complete =
    (status === 0 || status === 1) &&
    !parseError &&
    !audit?.error &&
    counts != null &&
    ['info', 'low', 'moderate', 'high', 'critical'].every(
      (key) => Number.isInteger(counts[key]) && counts[key] >= 0,
    ) &&
    audit?.advisories != null &&
    typeof audit.advisories === 'object' &&
    !Array.isArray(audit.advisories)
  const records = Object.values(audit?.advisories ?? {})
  return {
    parseError,
    complete,
    metadata: audit?.metadata,
    recordCount: complete ? records.length : null,
    uniqueGhsaCount: complete
      ? new Set(records.map((a) => a.github_advisory_id).filter(Boolean)).size
      : null,
    records: records.map((a) => ({
      id: a.id,
      ghsa: a.github_advisory_id,
      module: a.module_name,
      severity: a.severity,
      findings: a.findings,
    })),
  }
}
