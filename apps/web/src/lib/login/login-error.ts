import { textOf } from '../text/text'
import loginText from '../../text/login.gen'

const say = textOf(loginText)

/** A login refused, with the message the page shows. */
export class LoginError extends Error {
  constructor(
    readonly reason: 'passkey-required' | 'invalid' | 'rate-limited',
  ) {
    super(
      reason === 'passkey-required'
        ? say('login-error.text')
        : reason === 'rate-limited'
          ? say('login-error.text-2')
          : say('login-error.text-3'),
    )
  }
}
