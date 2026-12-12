/**
 * The Windows app's bridge, when this page runs in the app's window
 * (docs/clock-design.md 4.2): the app takes the decrypted clock and rings
 * it itself, so the page does not. Undefined in a browser.
 */
export interface AppBridge {
  invoke: (command: string, args?: Record<string, unknown>) => Promise<unknown>
}

export function appBridge(): AppBridge | undefined {
  if (typeof window === 'undefined') return undefined
  return (window as { __TAURI_INTERNALS__?: AppBridge }).__TAURI_INTERNALS__
}
