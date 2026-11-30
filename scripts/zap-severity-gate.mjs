import { readFile } from 'node:fs/promises'
import process from 'node:process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export function blockingAlerts(report, exceptions, now = new Date()) {
  if (
    !report ||
    !Array.isArray(report.site) ||
    report.site.length === 0 ||
    report.site.some((site) => !site || !Array.isArray(site.alerts))
  ) {
    throw new Error('ZAP report must contain scanned sites and alert arrays')
  }
  validateExceptions(exceptions, now)
  const alerts = (report.site ?? []).flatMap((site) =>
    (site.alerts ?? []).map((alert) => ({
      ...alert,
      site: site['@name'] ?? site.name ?? '',
    })),
  )
  return alerts.filter((alert) => {
    const risk = numberOrLabel(alert.riskcode ?? alert.riskdesc, {
      high: 3,
      medium: 2,
      low: 1,
    })
    const confidence = numberOrLabel(alert.confidence, {
      confirmed: 4,
      high: 3,
      medium: 2,
      low: 1,
    })
    if (risk < 3 || confidence < 2) return false
    return !isExcepted(exceptions, alert)
  })
}

function numberOrLabel(value, labels) {
  const numeric = Number.parseInt(String(value), 10)
  if (Number.isFinite(numeric)) return numeric
  const lower = String(value).toLowerCase()
  return (
    Object.entries(labels).find(([label]) => lower.includes(label))?.[1] ?? 0
  )
}

/**
 * An alert is excepted only when every one of its instances matches a valid
 * exception for the same rule. One excepted URL must not hide another,
 * unreviewed URL reported under the same rule; an alert without instances
 * cannot be checked and stays blocking.
 */
function isExcepted(exceptions, alert) {
  const pluginId = String(alert.pluginid ?? alert.alertRef ?? '')
  const patterns = exceptions
    .filter((exception) => String(exception.pluginId) === pluginId)
    .map((exception) => new RegExp(exception.urlPattern))
  const urls = (alert.instances ?? []).map(
    (instance) => instance.uri ?? instance.url ?? '',
  )
  if (patterns.length === 0 || urls.length === 0) return false
  return urls.every((url) => patterns.some((pattern) => pattern.test(url)))
}

function validateExceptions(exceptions, now) {
  for (const exception of exceptions) {
    if (
      !exception.pluginId ||
      !exception.urlPattern ||
      !exception.reason ||
      !exception.expires
    ) {
      throw new Error(
        'Every ZAP exception requires pluginId, urlPattern, reason, and expires',
      )
    }
    if (new Date(`${exception.expires}T23:59:59Z`) < now) {
      throw new Error(
        `Expired ZAP exception for ${exception.pluginId}: ${exception.expires}`,
      )
    }
    new RegExp(exception.urlPattern)
  }
}

async function main() {
  const [exceptionsPath, ...reportPaths] = process.argv.slice(2)
  if (!exceptionsPath || reportPaths.length === 0) {
    throw new Error(
      'Usage: node scripts/zap-severity-gate.mjs <exceptions.json> <report.json...>',
    )
  }
  const exceptions = JSON.parse(await readFile(exceptionsPath, 'utf8'))
  const blocked = []
  for (const reportPath of reportPaths) {
    const report = JSON.parse(await readFile(reportPath, 'utf8'))
    blocked.push(...blockingAlerts(report, exceptions))
  }
  if (blocked.length) {
    for (const alert of blocked) {
      console.error(
        `BLOCK: ${alert.alert ?? alert.name ?? alert.pluginid} (${alert.riskdesc}) at ${alert.site}`,
      )
    }
    throw new Error(
      `${blocked.length} high-risk, medium-confidence-or-higher ZAP finding(s) block this change`,
    )
  }
  console.log('No blocking ZAP findings')
}

if (
  process.argv[1] &&
  fileURLToPath(import.meta.url) === path.resolve(process.argv[1])
) {
  await main()
}
