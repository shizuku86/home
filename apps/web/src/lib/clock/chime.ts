/**
 * The sound of a timer: two short tones every second until stopped, made
 * with Web Audio. Browsers let a page sound only after it has been used,
 * so `prepare` is called from a press (starting a timer) to allow it.
 */
let context: AudioContext | undefined
let ringing: ReturnType<typeof setInterval> | undefined

function audio() {
  context ??= new AudioContext()
  return context
}

export function prepareChime() {
  void audio().resume()
}

/** Whether the browser lets the page sound now. */
export const canChime = () => context?.state === 'running'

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

export function startChime() {
  if (ringing) return
  const ring = () => {
    const now = audio().currentTime
    beep(now, 880)
    beep(now + 0.3, 1175)
  }
  ring()
  ringing = setInterval(ring, 1000)
}

export function stopChime() {
  clearInterval(ringing)
  ringing = undefined
}
