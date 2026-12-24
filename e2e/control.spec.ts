import type { Page } from '@playwright/test'

import { FakeApp } from './support/fake-app'
import { expect, test } from './support/fixtures'

// 制御 (docs/device-control.md): 制御する and 解除する hold and free the
// devices together, against the real API. In the Windows app's window the
// page hands the app the hold, and frees the devices when 解除する was
// pressed on the app's covering screen. The app is played in the page; its
// rules are tested in Rust.

interface HandedControl {
  controlled: boolean
  changedAt: number
}

test('制御する and 解除する hold and free the devices', async ({
  page,
  owner,
}) => {
  void owner
  await page.goto('/old')
  await page
    .getByRole('navigation', { name: 'メインナビゲーション' })
    .getByRole('link', { name: '制御' })
    .click()
  await expect(page).toHaveURL(/\/old\/control$/)
  const state = page.getByTestId('control-state')
  await expect(state).toHaveText('いまは制御していません。')

  await page.getByRole('button', { name: '制御する' }).click()
  await expect(state).toHaveText('いまは制御しています。')
  // Each button does only its own thing: pressed again, still held.
  await page.getByRole('button', { name: '制御する' }).click()
  await expect(state).toHaveText('いまは制御しています。')

  await page.reload()
  await expect(state).toHaveText('いまは制御しています。')
  await page.getByRole('button', { name: '解除する' }).click()
  await expect(state).toHaveText('いまは制御していません。')
})

test('in the Windows app, the page hands over the hold and frees it when asked', async ({
  page,
  owner,
}) => {
  void owner
  const app = await FakeApp.install(page)
  const handed = async () =>
    (await app.last('control_changed'))?.state as
      HandedControl | null | undefined

  await page.goto('/old/control')
  await expect.poll(async () => (await handed())?.controlled).toBe(false)

  await page.getByRole('button', { name: '制御する' }).click()
  await expect.poll(async () => (await handed())?.controlled).toBe(true)
  const held = (await handed())?.changedAt

  // 解除する pressed on the app's covering screen: the app answers with the
  // hold it freed, and the page frees it on the server.
  await app.answer('control_changed', { release: held })
  const state = page.getByTestId('control-state')
  await expect(state).toHaveText('いまは制御していません。')
  await app.answer('control_changed', { release: null })
  await expect.poll(async () => (await handed())?.controlled).toBe(false)
})

/** The iOS app's web view bridge, played in the page. */
async function installIos(page: Page) {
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

test('in the iOS app, the page hands over the hold', async ({
  page,
  owner,
}) => {
  void owner
  const handed = await installIos(page)
  const last = async () => (await handed()).at(-1)

  await page.goto('/old/control')
  await expect.poll(last).toBe(false)
  await page.getByRole('button', { name: '制御する' }).click()
  await expect.poll(last).toBe(true)
  await page.getByRole('button', { name: '解除する' }).click()
  await expect.poll(last).toBe(false)

  // Signed out for sure: the app is told nothing is held.
  await page.getByRole('button', { name: '制御する' }).click()
  await expect.poll(last).toBe(true)
  await page.goto('/old/settings/security')
  await page.getByRole('button', { name: 'ログアウト' }).click()
  await page.waitForURL('**/login')
  await expect.poll(last).toBe(null)
})

test('in the iOS app, a session not read yet or not readable frees nothing', async ({
  page,
  owner,
}) => {
  void owner
  const handed = await installIos(page)
  // The session cannot be read (the network is down).
  await page.route('**/api/auth/get-session*', (route) =>
    route.fulfill({ status: 500, json: {} }),
  )
  await page.goto('/old/control')
  await page.waitForTimeout(2000)
  expect(await handed()).not.toContain(null)
})

test('in the iOS app, the page registers the device for notifications', async ({
  page,
  owner,
}) => {
  void owner
  await installIos(page)
  const registered = page.waitForRequest(
    (request) =>
      request.url().endsWith('/api/v1/control/devices') &&
      request.method() === 'PUT',
  )
  await page.goto('/old/control')
  expect((await registered).postDataJSON()).toEqual({ token: 'ab'.repeat(32) })
})
