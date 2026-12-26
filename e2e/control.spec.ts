import type { Page } from '@playwright/test'

import { CookieJar } from './support/cookie-jar'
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
  backend,
  owner,
}) => {
  void owner
  const handed = await installIos(page)
  const last = async () => (await handed()).at(-1)

  await page.goto('/old/control')
  await expect.poll(last).toBe(false)
  await page.getByRole('button', { name: '制御する' }).click()
  await expect.poll(last).toBe(true)
  // The app covers itself; its 解除する frees the devices.
  await page
    .getByTestId('app-control-cover')
    .getByRole('button', { name: '解除する' })
    .click()
  await expect.poll(last).toBe(false)

  // Signed out for sure: the app is told nothing is held. (Covered, the
  // app has no ログアウト to press: the session ends from elsewhere.)
  await page.getByRole('button', { name: '制御する' }).click()
  await expect.poll(last).toBe(true)
  backend.browser = new CookieJar()
  await page.goto('/old/control')
  await expect.poll(last).toBe(null)
  await expect(page.getByTestId('app-control-cover')).toHaveCount(0)
})

for (const width of [390, 1024]) {
  test(`in the iOS app, the whole app is covered while held at ${width}px`, async ({
    page,
    owner,
  }) => {
    await page.setViewportSize({ width, height: 844 })
    await installIos(page)
    owner.signInBrowser()
    await page.goto('/library')
    const cover = page.getByTestId('app-control-cover')
    await expect(
      page.getByRole('heading', { name: '蔵書' }).first(),
    ).toBeVisible()
    await expect(cover).toHaveCount(0)

    // 制御する pressed on another device: read within a few seconds.
    await owner.expect(owner.api('/control', 'PUT', { controlled: true }))
    await expect(cover).toBeVisible({ timeout: 10_000 })
    await expect(
      cover.getByRole('heading', { name: '制御しています' }),
    ).toBeVisible()
    // Already in force: 制御する cannot be pressed, and nothing behind it
    // can be reached, nor Esc take it away.
    await expect(cover.getByRole('button', { name: '制御する' })).toBeDisabled()
    await page.keyboard.press('Escape')
    await expect(cover).toBeVisible()
    await expect(
      page
        .getByRole('link', { name: '設定', includeHidden: true })
        .first()
        .click({ timeout: 1_000 }),
    ).rejects.toThrow()
    // It stays on every page and after reading again.
    await page.goto('/settings')
    await expect(cover).toBeVisible()

    await cover.getByRole('button', { name: '解除する' }).click()
    await expect(cover).toHaveCount(0)
    await expect(
      page.getByRole('heading', { name: '設定' }).first(),
    ).toBeVisible()
  })
}

test('in a browser, nothing is covered while held', async ({ page, owner }) => {
  owner.signInBrowser()
  await owner.expect(owner.api('/control', 'PUT', { controlled: true }))
  await page.goto('/library')
  await page.waitForTimeout(1500)
  await expect(page.getByTestId('app-control-cover')).toHaveCount(0)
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

for (const order of ['covered, then ringing', 'ringing, then covered']) {
  test(`in the iOS app, a ringing timer stands over the cover (${order})`, async ({
    page,
    owner,
  }) => {
    await page.clock.install({ time: new Date(2026, 11, 14, 9, 0, 0) })
    await page.setViewportSize({ width: 390, height: 844 })
    await installIos(page)
    await owner.enter(page, '/utilities/timer')
    await page.getByLabel('秒').fill('30')
    await page.getByRole('button', { name: '開始' }).click()
    const cover = page.getByTestId('app-control-cover')
    const ringing = page.getByRole('dialog', { name: 'タイマー' })
    const hold = async () => {
      await owner.expect(owner.api('/control', 'PUT', { controlled: true }))
      await page.clock.runFor(3500)
      await expect(cover).toBeVisible()
    }
    if (order === 'covered, then ringing') await hold()
    await page.clock.fastForward('00:31')
    await expect(ringing).toBeVisible()
    if (order === 'ringing, then covered') await hold()
    // The window takes nothing for a moment after opening.
    await page.clock.runFor(500)
    await ringing.getByRole('button', { name: '止める' }).click()
    await expect(ringing).toHaveCount(0)
    // Stopped, the cover is there again.
    await expect(cover).toBeVisible()
    await expect(cover.getByRole('button', { name: '解除する' })).toBeEnabled()
  })
}

test('in the iOS app, a cover closed by the browser opens again under the ringing timer', async ({
  page,
  owner,
}) => {
  await page.clock.install({ time: new Date(2026, 11, 14, 9, 0, 0) })
  await page.setViewportSize({ width: 390, height: 844 })
  await installIos(page)
  await owner.enter(page, '/utilities/timer')
  await page.getByLabel('秒').fill('30')
  await page.getByRole('button', { name: '開始' }).click()
  const cover = page.getByTestId('app-control-cover')
  const ringing = page.getByRole('dialog', { name: 'タイマー' })
  await owner.expect(owner.api('/control', 'PUT', { controlled: true }))
  await page.clock.runFor(3500)
  await expect(cover).toBeVisible()
  await page.clock.fastForward('00:31')
  await expect(ringing).toBeVisible()
  // The browser closes the cover: it opens again by itself.
  await cover.evaluate((dialog: HTMLDialogElement) => dialog.close())
  await page.clock.runFor(100)
  await expect(cover).toBeVisible()
  await page.clock.runFor(500)
  await ringing.getByRole('button', { name: '止める' }).click()
  await expect(ringing).toHaveCount(0)
  await expect(cover).toBeVisible()
})
