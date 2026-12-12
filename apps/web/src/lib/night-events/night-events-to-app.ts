import type { AppBridge } from '../app-bridge'
import { sleepRoute } from '../sleep/sleep-route'
import { appPendingOf } from './app-pending'

/**
 * One look: takes the events the Windows app keeps, writes them to the
 * sleep records, and tells the app which of its checked ids the records
 * have (docs/windows-app-design.md 7). Nothing is said when anything
 * fails: the app hands the same events over at the next look.
 */
export async function handNightEvents(bridge: AppBridge) {
  // The records not open (the keys closed): nothing to write with.
  const engine = sleepRoute.current()
  if (!engine) return
  const pending = appPendingOf(await bridge.invoke('pending_events'))
  if (!pending) return
  const ids = await engine.nightEvents(pending.events, pending.checked)
  await bridge.invoke('events_seen', { ids })
}
