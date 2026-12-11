/**
 * A countdown as plain values. Running, it holds when it ends; paused, the
 * time left. It is due once its end has passed and nobody has stopped it.
 */
export interface ClockTimer {
  id: string
  name: string
  length: number
  endsAt: number | null
  left: number
}

export const startTimer = (
  id: string,
  name: string,
  length: number,
  now: number,
): ClockTimer => ({ id, name, length, endsAt: now + length, left: length })

export const remaining = (timer: ClockTimer, now: number) =>
  timer.endsAt === null ? timer.left : Math.max(0, timer.endsAt - now)

export const isRunning = (timer: ClockTimer) => timer.endsAt !== null

export const isDue = (timer: ClockTimer, now: number) =>
  timer.endsAt !== null && now >= timer.endsAt

export const pauseTimer = (timer: ClockTimer, now: number): ClockTimer =>
  timer.endsAt === null
    ? timer
    : { ...timer, endsAt: null, left: remaining(timer, now) }

export const resumeTimer = (timer: ClockTimer, now: number): ClockTimer =>
  timer.endsAt === null ? { ...timer, endsAt: now + timer.left } : timer

/** Rings again `by` from now: 1 分延ばす. */
export const extendTimer = (
  timer: ClockTimer,
  now: number,
  by: number,
): ClockTimer => ({ ...timer, endsAt: now + by, left: by })
