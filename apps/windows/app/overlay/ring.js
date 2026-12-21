// The ringing window: shows what rings first in line, and ends it only
// with its buttons (止める; スヌーズ for an alarm, 1分延ばす for a timer).
// The wake alarm has おはよう apart from them, which works from the wake
// time and ends the night too; stopping the alarm is not おはよう.
// The app plays the sound and closes the window once nothing rings.

const invoke = (command, args) =>
  window.__TAURI_INTERNALS__.invoke(command, args)

const title = document.getElementById('title')
const name = document.getElementById('name')
const due = document.getElementById('due')
const second = document.getElementById('second')
const stop = document.getElementById('stop')
const waking = document.getElementById('waking')
const wake = document.getElementById('wake')
const wakeNote = document.getElementById('wake-note')

let shown

// A refusal of おはよう, shown with the ring it was for.
let refused

function render(ring) {
  shown = ring
  if (!ring) {
    for (const button of [second, stop, wake]) button.disabled = true
    return
  }
  document.title = ring.title
  title.textContent = ring.title
  name.textContent = ring.name
  due.textContent = ring.due
  second.textContent =
    ring.kind === 'timer'
      ? say('extend')
      : say('snooze', { minutes: ring.snoozeMinutes })
  second.classList.toggle('invisible', false)
  second.disabled = false
  stop.disabled = false
  // Kept in place when hidden, so nothing moves under a press.
  waking.classList.toggle('invisible', ring.kind !== 'wake')
  wake.disabled = !ring.canWake
  wakeNote.textContent =
    refused?.key === ring.key
      ? refused.text
      : ring.wakeFrom && !ring.canWake
        ? say('wake-from', { time: ring.wakeFrom })
        : ''
}

async function refresh() {
  try {
    render(await invoke('ring_status'))
  } catch {
    render(undefined)
  }
}

async function run(command) {
  if (!shown) return
  const key = shown.key
  render(undefined)
  try {
    await invoke(command, { key })
  } finally {
    await refresh()
  }
}

second.addEventListener('click', () =>
  run(shown?.kind === 'timer' ? 'ring_extend' : 'ring_snooze'),
)
stop.addEventListener('click', () => run('ring_stop'))
wake.addEventListener('click', async () => {
  if (!shown) return
  const key = shown.key
  render(undefined)
  try {
    await invoke('ring_wake', { key })
  } catch (error) {
    refused = {
      key,
      text: typeof error === 'string' ? error : say('wake-failed'),
    }
  } finally {
    await refresh()
  }
})

// The words first, then what rings, twice a second.
loadPageText('ring').then(() => {
  refresh()
  setInterval(refresh, 500)
})
