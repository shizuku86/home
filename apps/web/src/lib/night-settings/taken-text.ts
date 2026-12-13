import type { NightSettingsTaken } from './night-settings-to-app'

/** `2026-12-14T22:00:00` as `12月14日 22:00`. */
function localText(at: string) {
  const [date, time] = at.split('T')
  const [, month, day] = date.split('-').map(Number)
  return `${month}月${day}日 ${time.slice(0, 5)}`
}

/** When this PC takes the night settings, in words. */
export function takenText(taken: NightSettingsTaken) {
  switch (taken.kind) {
    case 'now':
      return 'このPCでは、いまの設定が効いています。'
    case 'from':
      return `このPCでは、制限を緩める変更が ${localText(taken.at)} から効きます。それまでは前の設定のままです。`
    case 'none':
      return undefined
  }
}
