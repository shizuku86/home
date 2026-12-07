/**
 * Set when the user chose not to keep the keys on this device: they then
 * ask for the login password on every visit. Kept across sign-out, like
 * the checkpoint.
 */
const NO_HOLD_PREFIX = 'shizuku86-e2ee-nohold:'

export function holdingDeclined(authUserId: string) {
  try {
    return window.localStorage.getItem(NO_HOLD_PREFIX + authUserId) !== null
  } catch {
    return false
  }
}

export function declineHolding(authUserId: string, decline: boolean) {
  try {
    if (decline) window.localStorage.setItem(NO_HOLD_PREFIX + authUserId, '1')
    else window.localStorage.removeItem(NO_HOLD_PREFIX + authUserId)
  } catch {
    // Storage blocked: nothing is kept on this device anyway.
  }
}
