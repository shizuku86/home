/**
 * The Windows app's bridge, when this page runs in the app's window
 * (docs/windows-app-design.md 4): the page hands the app what it
 * decrypted, the clock to ring (docs/clock-design.md 4.2) and the newest
 * sleep record, so the app rings and restricts on its own. Undefined in a
 * browser.
 */
export interface AppBridge {
  invoke: (command: string, args?: Record<string, unknown>) => Promise<unknown>
}

export function appBridge(): AppBridge | undefined {
  if (typeof window === 'undefined') return undefined
  return (window as { __TAURI_INTERNALS__?: AppBridge }).__TAURI_INTERNALS__
}

/**
 * The iOS and iPadOS app's bridge, when this page runs in the app's web
 * view (`window.webkit.messageHandlers.home`). It takes the devices' hold
 * and the newest sleep record (docs/device-control.md); undefined in a
 * browser.
 */
export function iosBridge(): AppBridge | undefined {
  if (typeof window === 'undefined') return undefined
  const handler = (
    window as {
      webkit?: {
        messageHandlers?: {
          home?: { postMessage: (body: unknown) => Promise<unknown> }
        }
      }
    }
  ).webkit?.messageHandlers?.home
  if (!handler) return undefined
  return {
    invoke: (command, args = {}) => handler.postMessage({ command, args }),
  }
}
