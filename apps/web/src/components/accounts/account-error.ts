/** A refusal as the page shows it; a failed request asks to try again. */
export function errorText(cause: unknown) {
  return cause instanceof Error && cause.name !== 'TypeError'
    ? cause.message
    : '処理できませんでした。通信を確かめて、もう一度お試しください。'
}
