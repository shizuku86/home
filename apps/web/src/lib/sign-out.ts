import { authClient } from './auth-client'
import { forgetDeviceKeys } from './device-keys'
import { clearStored } from './stored'

/**
 * Signs out and leaves nothing of the library, and no encryption key, in
 * this browser. Warns when the browser kept something back.
 */
export async function signOut() {
  await authClient.signOut()
  clearStored()
  if (!(await forgetDeviceKeys()))
    window.alert(
      'この端末のデータを消せませんでした。ブラウザのサイトデータを削除してください。',
    )
}
