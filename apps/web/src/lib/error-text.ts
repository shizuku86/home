import { textOf } from './text/text'
import appText from '../text/app.gen'

const say = textOf(appText)

/**
 * A refusal as a page shows it: the error's own words, or, for a request
 * that never reached the server (a `TypeError` from `fetch`), `fallback`.
 */
export function errorText(cause: unknown, fallback = say('error-text.text')) {
  return cause instanceof Error && cause.name !== 'TypeError'
    ? cause.message
    : fallback
}
