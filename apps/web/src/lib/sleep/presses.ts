import { sleepCall } from './sleep-route'
import type { Pressed } from './sleep-types'

/**
 * おはよう: ends the latest open night of the past day, or records the
 * waking time alone. The records decide, so a page opened before the
 * おやすみ (another device, a tab left open) still ends that night.
 */
export async function goodMorning(now = new Date()): Promise<Pressed> {
  return sleepCall((engine) => engine.sleeps.wake(now.toISOString()))
}

/** おやすみ: a new night that おはよう completes. */
export async function goodNight(now = new Date()): Promise<Pressed> {
  return {
    kind: 'created',
    record: await sleepCall((engine) =>
      engine.sleeps.create({ sleptAt: now.toISOString(), wokeAt: null }),
    ),
  }
}

/** Takes back one press. */
export async function undoPress(pressed: Pressed) {
  // Only the record as the press left it: a change made since stays.
  const { id, updatedAt, sleptAt } = pressed.record
  await sleepCall((engine) =>
    pressed.kind === 'created'
      ? engine.sleeps.remove(id, updatedAt)
      : engine.sleeps.update(id, {
          sleptAt,
          wokeAt: null,
          expectedUpdatedAt: updatedAt,
        }),
  )
}
