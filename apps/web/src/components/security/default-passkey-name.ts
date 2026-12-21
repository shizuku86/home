import { textOf } from '#/lib/text/text'
import securityText from '#/text/security.gen'

const say = textOf(securityText)

/** A first name for a new passkey: the kind of device it was made on. */
export function defaultPasskeyName(userAgent = navigator.userAgent) {
  if (/iPhone/i.test(userAgent)) return 'iPhone'
  if (/iPad/i.test(userAgent)) return 'iPad'
  if (/Android/i.test(userAgent)) return say('default-passkey-name.message')
  if (/Windows/i.test(userAgent)) return 'Windows PC'
  if (/Macintosh|Mac OS X/i.test(userAgent)) return 'Mac'
  if (/Linux/i.test(userAgent)) return 'Linux PC'
  return say('default-passkey-name.message-2')
}
