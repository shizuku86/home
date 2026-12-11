/**
 * The sound of an alarm or a timer: a pattern of tones every second until
 * stopped, made with Web Audio. Browsers let a page sound only after it
 * has been used, so `prepareChime` is called from a press (starting a
 * timer, saving an alarm) to allow it.
 */
import { useSyncExternalStore } from 'react'

import type { ChimeSound } from './alarm'

let context: AudioContext | undefined
let ringing: ReturnType<typeof setInterval> | undefined
const listeners = new Set<() => void>()
const tell = () => {
  for (const listener of listeners) listener()
}

function audio() {
  if (!context) {
    context = new AudioContext()
    // The browser may stop the sound again later (another tab, sleep).
    context.addEventListener('statechange', tell)
  }
  return context
}

/** Asks the browser to let the page sound; call it from a press. */
export function prepareChime() {
  audio()
    .resume()
    .catch(() => undefined)
    .finally(tell)
}

/** Whether the page may sound: false until a press lets it, or after the browser stops it. */
export function canChime() {
  return context?.state === 'running'
}

/** `canChime`, kept up to date for a page. */
export const useCanChime = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    canChime,
    () => false,
  )

function beep(at: number, frequency: number) {
  const sound = audio()
  const tone = sound.createOscillator()
  const volume = sound.createGain()
  tone.frequency.value = frequency
  volume.gain.setValueAtTime(0.0001, at)
  volume.gain.exponentialRampToValueAtTime(0.3, at + 0.02)
  volume.gain.exponentialRampToValueAtTime(0.0001, at + 0.25)
  tone.connect(volume).connect(sound.destination)
  tone.start(at)
  tone.stop(at + 0.3)
}

/** Each sound: tones (Hz) and their offsets (s), once a second. */
const patterns: Record<ChimeSound, [number, number][]> = {
  bell: [
    [1318, 0],
    [1046, 0.35],
  ],
  beep: [
    [880, 0],
    [880, 0.15],
    [880, 0.3],
    [880, 0.45],
  ],
  soft: [[523, 0]],
}

export function startChime(sound: ChimeSound = 'beep') {
  stopChime()
  const ring = () => {
    const now = audio().currentTime
    for (const [frequency, offset] of patterns[sound])
      beep(now + offset, frequency)
  }
  ring()
  ringing = setInterval(ring, 1000)
}

export function stopChime() {
  clearInterval(ringing)
  ringing = undefined
}
