// The ringing window: shows what rings first in line, and ends it only
// with its buttons (止める; スヌーズ for an alarm, 1分延ばす for a timer).
// The app plays the sound and closes the window once nothing rings.

const invoke = (command, args) =>
  window.__TAURI_INTERNALS__.invoke(command, args)

const title = document.getElementById('title')
const name = document.getElementById('name')
const due = document.getElementById('due')
const second = document.getElementById('second')
const stop = document.getElementById('stop')

let shown

function render(ring) {
  shown = ring
  const buttons = [second, stop]
  if (!ring) {
    for (const button of buttons) button.disabled = true
    return
  }
  document.title = ring.title
  title.textContent = ring.title
  name.textContent = ring.name
  due.textContent = ring.due
  second.textContent =
    ring.kind === 'alarm' ? `スヌーズ（${ring.snoozeMinutes}分）` : '1分延ばす'
  second.classList.toggle('invisible', false)
  for (const button of buttons) button.disabled = false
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
  run(shown?.kind === 'alarm' ? 'ring_snooze' : 'ring_extend'),
)
stop.addEventListener('click', () => run('ring_stop'))

refresh()
setInterval(refresh, 500)
