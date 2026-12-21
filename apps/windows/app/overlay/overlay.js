// The restriction screen (docs/windows-app-design.md, 5 and 6): the time,
// おはよう from the wake time, and the emergency unlock; for the devices'
// hold (制御, docs/device-control.md), 制御する (already on) and 解除する;
// or, for a trial cover, the time left and 試しを終える. The app's rules decide; this page
// only asks and shows the answer.

const invoke = (command, args) =>
  window.__TAURI_INTERNALS__.invoke(command, args)

const $ = (id) => document.getElementById(id)

/** `2026-12-11T07:00:00` (local) → `07:00`. */
const hhmm = (text) => text.slice(11, 16)

/** Milliseconds from `from` to `to`, both local times as text. */
const between = (from, to) => new Date(to).getTime() - new Date(from).getTime()

const countdown = (ms) => {
  const seconds = Math.max(0, Math.ceil(ms / 1000))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

let latest = null

/** The cover now: the night, if it is on, before the hold and a trial. */
function render(cover) {
  const night = cover.night
  const isNight = night.phase === 'restricted'
  const isControl = !isNight && cover.control
  const isTrial = !isNight && !isControl && cover.trialSeconds !== null
  $('night-view').hidden = !isNight
  $('control-view').hidden = !isControl
  $('trial-view').hidden = !isTrial
  if (isNight) renderNight(night)
  if (isControl || isTrial) renderClock()
  if (isTrial) renderTrial(cover.trialSeconds)
}

function renderClock() {
  latest = null
  const now = new Date()
  $('clock').textContent =
    `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
}

function renderTrial(seconds) {
  $('trial-note').textContent = say('trial.left', {
    countdown: countdown(seconds * 1000),
  })
}

function renderNight(view) {
  latest = view
  $('clock').textContent = hhmm(view.now)
  $('wake').disabled = !view.canWake
  $('wake-note').textContent = view.canWake
    ? say('night.can-wake')
    : say('night.wake-from', { time: hhmm(view.wakeAt) })
  const asked = view.unlockAt !== null
  $('open-unlock').disabled = asked
  $('cancel-unlock').classList.toggle('invisible', !asked)
  $('unlock-note').textContent = asked
    ? say('night.unlock-wait', {
        countdown: countdown(between(view.now, view.unlockAt)),
        minutes: view.unlockMinutes,
      })
    : ''
}

async function refresh() {
  try {
    render(await invoke('cover_status'))
  } catch {
    // The app is closing the screen; nothing to show.
  }
}

async function run(command, args, messageId) {
  $(messageId).textContent = ''
  try {
    await invoke(command, args)
    await refresh()
    return true
  } catch (refusal) {
    $(messageId).textContent = String(refusal)
    return false
  }
}

// おはよう
$('wake').addEventListener('click', () => run('wake', {}, 'message'))

// The emergency unlock: a dialog. Right after it opens, clicks are ignored
// for a moment, so a double click on 緊急解除 does nothing inside it.
const dialog = $('unlock-dialog')
let openedAt = 0

$('open-unlock').addEventListener('click', () => {
  if (!latest || latest.phase !== 'restricted') return
  $('dialog-note').textContent = say('unlock.lead', {
    wait: latest.waitMinutes,
    minutes: latest.unlockMinutes,
  })
  $('phrase').textContent = latest.phrase
  $('phrase-input').value = ''
  $('reason-input').value = ''
  $('dialog-message').textContent = ''
  openedAt = performance.now()
  dialog.showModal()
  $('phrase-input').focus()
})

dialog.addEventListener(
  'click',
  (event) => {
    if (performance.now() - openedAt < 400) {
      event.preventDefault()
      event.stopPropagation()
      return
    }
    // A click on the backdrop (outside the dialog's box) closes it.
    const box = dialog.getBoundingClientRect()
    const inside =
      event.clientX >= box.left &&
      event.clientX <= box.right &&
      event.clientY >= box.top &&
      event.clientY <= box.bottom
    if (!inside) dialog.close()
  },
  true,
)

$('close-dialog').addEventListener('click', () => dialog.close())

// The phrase is typed, not pasted.
$('phrase-input').addEventListener('paste', (event) => event.preventDefault())
$('phrase-input').addEventListener('drop', (event) => event.preventDefault())

$('unlock-form').addEventListener('submit', async (event) => {
  event.preventDefault()
  const reason = $('reason-input').value.trim()
  const asked = await run(
    'ask_unlock',
    { phrase: $('phrase-input').value, reason: reason || null },
    'dialog-message',
  )
  if (asked) dialog.close()
})

// 解除する: this PC is free at once; the site's window frees the rest.
$('release').addEventListener('click', () =>
  run('control_release', {}, 'message'),
)

// 試しを終える
$('end-trial').addEventListener('click', () => run('end_trial', {}, 'message'))

// 解除を取りやめる
$('cancel-unlock').addEventListener('click', () => run('relock', {}, 'message'))

// The words first, then the state, every second.
loadPageText('overlay').then(() => {
  refresh()
  setInterval(refresh, 1000)
})
