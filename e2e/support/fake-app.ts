import type { Page } from '@playwright/test'

/** One call the page made to the Windows app. */
export interface AppCall {
  command: string
  args: Record<string, unknown>
}

/**
 * The Windows app's bridge, played in the page (docs/windows-app-design.md
 * 4): it keeps every call, and answers `clock_changed` with the changes
 * "made in its ringing window" until `clock_actions_done` says they are
 * saved. No real app is reached.
 */
export class FakeApp {
  private constructor(private readonly page: Page) {}

  /** Installs the bridge before the page's scripts run. */
  static async install(page: Page) {
    await page.addInitScript(() => {
      const calls: unknown[] = []
      let actions: { id: string }[] = []
      Object.assign(window, {
        appCalls: calls,
        setAppActions: (next: { id: string }[]) => {
          actions = next
        },
        __TAURI_INTERNALS__: {
          invoke: (command: string, args?: { ids?: string[] }) => {
            calls.push({ command, args: structuredClone(args ?? {}) })
            if (command === 'clock_actions_done')
              actions = actions.filter((a) => !args?.ids?.includes(a.id))
            return Promise.resolve(command === 'clock_changed' ? actions : null)
          },
        },
      })
    })
    return new FakeApp(page)
  }

  /** Every call so far. */
  calls() {
    return this.page.evaluate(
      () => (window as unknown as { appCalls: AppCall[] }).appCalls,
    )
  }

  /** The arguments of the last `command`. */
  async last(command: string) {
    return (await this.calls())
      .filter((call) => call.command === command)
      .at(-1)?.args
  }

  /** What the app gives back to `clock_changed` from now on. */
  setActions(actions: unknown[]) {
    return this.page.evaluate(
      (next) =>
        (
          window as unknown as { setAppActions: (a: unknown[]) => void }
        ).setAppActions(next),
      actions,
    )
  }
}
