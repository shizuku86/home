/** A login refused, with the message the page shows. */
export class LoginError extends Error {
  constructor(
    readonly reason: 'passkey-required' | 'invalid' | 'rate-limited',
  ) {
    super(
      reason === 'passkey-required'
        ? 'Passkey が登録されているため、Passkey でログインしてください。'
        : reason === 'rate-limited'
          ? '試行が多すぎます。1分ほど待ってから、もう一度お試しください。'
          : 'メールアドレスまたはパスワードを確認してください。',
    )
  }
}
