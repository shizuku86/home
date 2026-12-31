import type { Page } from '@playwright/test'

export interface HandedControl {
  controlled: boolean
  changedAt: number
}

/** The iOS app's web view bridge, played in the page. */
export async function installIos(page: Page) {
  await page.addInitScript(() => {
    const posted: unknown[] = []
    Object.assign(window, {
      iosPosted: posted,
      webkit: {
        messageHandlers: {
          home: {
            postMessage: (body: { command: string }) => {
              posted.push(structuredClone(body))
              return Promise.resolve(
                body.command === 'push_token'
                  ? { token: 'ab'.repeat(32) }
                  : { release: null },
              )
            },
          },
        },
      },
    })
  })
  /** Every hold handed over so far (null: signed out). */
  return () =>
    page.evaluate(() =>
      (
        window as unknown as {
          iosPosted: {
            command: string
            args: { state: HandedControl | null }
          }[]
        }
      ).iosPosted
        .filter((p) => p.command === 'control_changed')
        .map((p) => p.args.state && p.args.state.controlled),
    )
}
