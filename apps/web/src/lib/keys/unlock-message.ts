import { textOf } from '../text/text'
import keysText from '../../text/keys.gen'

const say = textOf(keysText)

/** What went wrong opening the keys, said for the user. */
export function unlockMessage(
  cause: unknown,
  what = say('unlock-message.text'),
) {
  const message = cause instanceof Error ? cause.message : ''
  if (/decryption failed/.test(message))
    return say('unlock-message.message', { what })
  if (/rolled back/.test(message)) return say('unlock-message.message-2')
  if (/certificate|public keys/.test(message))
    return say('unlock-message.message-3')
  if (/out of range|recovery key/.test(message))
    return say('unlock-message.message-4', { what })
  return say('unlock-message.message-5')
}
