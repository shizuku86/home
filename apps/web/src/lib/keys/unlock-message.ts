/** What went wrong opening the keys, said for the user. */
export function unlockMessage(cause: unknown, what = 'パスワード') {
  const message = cause instanceof Error ? cause.message : ''
  if (/decryption failed/.test(message)) return `${what}が違います。`
  if (/rolled back/.test(message))
    return 'サーバーが以前より古い状態を返しました。安全のため開けません。'
  if (/certificate|public keys/.test(message))
    return '証明が正しくありません。安全のため開けません。'
  if (/out of range|recovery key/.test(message))
    return `${what}の形式が正しくありません。`
  return '開けませんでした。'
}
