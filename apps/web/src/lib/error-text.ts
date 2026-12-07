/**
 * A refusal as a page shows it: the error's own words, or, for a request
 * that never reached the server (a `TypeError` from `fetch`), `fallback`.
 */
export function errorText(
  cause: unknown,
  fallback = '処理できませんでした。通信を確かめて、もう一度お試しください。',
) {
  return cause instanceof Error && cause.name !== 'TypeError'
    ? cause.message
    : fallback
}
