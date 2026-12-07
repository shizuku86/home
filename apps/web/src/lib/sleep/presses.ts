import { sleepRequest } from './sleep-route'
import type { Pressed, SleepRecord } from './sleep-types'

/**
 * おはよう: the server ends the latest open night of the past day, or
 * records the waking time alone. It decides, so a page opened before the
 * おやすみ (another device, a tab left open) still ends that night.
 */
export async function goodMorning(now = new Date()): Promise<Pressed> {
  return sleepRequest<Pressed>('/wake', {
    method: 'POST',
    body: JSON.stringify({ wokeAt: now.toISOString() }),
  })
}

/** おやすみ: a new night that おはよう completes. */
export async function goodNight(now = new Date()): Promise<Pressed> {
  return {
    kind: 'created',
    record: await sleepRequest<SleepRecord>('', {
      method: 'POST',
      body: JSON.stringify({ sleptAt: now.toISOString(), wokeAt: null }),
    }),
  }
}

/** Takes back one press. */
export async function undoPress(pressed: Pressed) {
  // Only the record as the press left it: a change made since stays.
  const { id, updatedAt, sleptAt } = pressed.record
  const path = `/${encodeURIComponent(id)}`
  if (pressed.kind === 'created')
    await sleepRequest<undefined>(
      updatedAt
        ? `${path}?expectedUpdatedAt=${encodeURIComponent(updatedAt)}`
        : path,
      { method: 'DELETE' },
    )
  else
    await sleepRequest<SleepRecord>(path, {
      method: 'PATCH',
      body: JSON.stringify({
        sleptAt,
        wokeAt: null,
        expectedUpdatedAt: updatedAt,
      }),
    })
}
