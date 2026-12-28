import type { Page } from '@playwright/test'

import { expect, test } from './support/fixtures'

// The new UI on a phone, as Twitter's: the page alone in the middle, the
// menu slid in from the left (by the icon at the top left, or a swipe to
// the right), and the right column slid in from the right by what is
// pressed in the middle.

test.use({ hasTouch: true })

/** A finger moved across the page, from one point to another. */
async function swipe(
  page: Page,
  from: { x: number; y: number },
  to: { x: number; y: number },
) {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [from],
  })
  for (let step = 1; step <= 5; step++)
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [
        {
          x: from.x + ((to.x - from.x) * step) / 5,
          y: from.y + ((to.y - from.y) * step) / 5,
        },
      ],
    })
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
  })
  await cdp.detach()
}

test('the menu slides in from the left: by the icon, or a swipe', async ({
  page,
  owner,
}) => {
  owner.signInBrowser()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await expect(
    page.getByRole('button', { name: 'メニューを開く' }),
  ).toBeVisible()
  const drawer = page.getByRole('dialog', { name: 'メニュー' })

  // The icon at the top left opens it, with the profile at its top.
  await page.getByRole('button', { name: 'メニューを開く' }).click()
  await expect(drawer).toBeVisible()
  await expect(
    drawer.getByRole('link', { name: /のプロフィール$/ }),
  ).toBeVisible()
  await expect(drawer.getByRole('link', { name: '蔵書' })).toBeVisible()
  await drawer.getByRole('button', { name: 'メニューを閉じる' }).click()
  await expect(drawer).toHaveCount(0)

  // A swipe to the right from the left part of the page opens it.
  await swipe(page, { x: 40, y: 400 }, { x: 300, y: 410 })
  await expect(drawer).toBeVisible()
  // Swiped back to the left, it closes.
  await page.waitForTimeout(450)
  await swipe(page, { x: 250, y: 400 }, { x: 40, y: 405 })
  await expect(drawer).toHaveCount(0)

  // A swipe begun on the right part, or mostly down, does not.
  await swipe(page, { x: 250, y: 400 }, { x: 380, y: 400 })
  await swipe(page, { x: 40, y: 200 }, { x: 140, y: 600 })
  await expect(drawer).toHaveCount(0)

  // Choosing a page goes there, the menu closed.
  await page.getByRole('button', { name: 'メニューを開く' }).click()
  await drawer.getByRole('link', { name: '生活' }).click()
  await expect(page).toHaveURL(/\/life$/)
  await expect(drawer).toHaveCount(0)
})

test('wider than a phone, a swipe does not slide the menu in', async ({
  page,
  owner,
}) => {
  owner.signInBrowser()
  await page.setViewportSize({ width: 800, height: 900 })
  await page.goto('/')
  await expect(page.getByTestId('new-left')).toBeVisible()
  await swipe(page, { x: 120, y: 400 }, { x: 500, y: 410 })
  await expect(page.getByRole('dialog', { name: 'メニュー' })).toHaveCount(0)
})

test('the right column slides in from the right where it is not beside the page', async ({
  page,
  owner,
}) => {
  owner.signInBrowser()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  const open = page.getByRole('button', { name: '右の列を開く' })
  await open.click()
  const panel = page.getByRole('dialog', { name: '右の列' })
  await expect(panel.getByRole('link', { name: 'ソースコード' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(panel).toHaveCount(0)

  // A press on the page left beside it closes it, though not at once.
  await open.click()
  await page.mouse.click(10, 400)
  await expect(panel).toBeVisible()
  await page.waitForTimeout(450)
  await page.mouse.click(10, 400)
  await expect(panel).toHaveCount(0)

  // Where the column stands, there is no such button.
  await page.setViewportSize({ width: 1440, height: 900 })
  await expect(open).toBeHidden()
  await expect(
    page.getByTestId('new-right').getByRole('link', { name: 'ソースコード' }),
  ).toBeVisible()
})

test('the pages stand as levels: a page, its category, the home, the menu', async ({
  page,
  owner,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await owner.enter(page, '/')
  const bar = page.getByRole('navigation', { name: 'メニュー' })
  const drawer = page.getByRole('dialog', { name: 'メニュー' })
  const heading = (name: string) =>
    page.getByRole('heading', { level: 1, name, exact: true })
  const right = () => swipe(page, { x: 60, y: 30 }, { x: 320, y: 35 })

  // Through several categories, then into a page of the last.
  await bar.getByRole('link', { name: 'カレンダー' }).click()
  await expect(heading('カレンダー')).toBeVisible()
  await bar.getByRole('link', { name: '通知' }).click()
  await expect(heading('通知')).toBeVisible()
  await bar.getByRole('link', { name: '生活' }).click()
  await expect(heading('生活')).toBeVisible()
  await page.getByRole('link', { name: '写真・自炊・ほかの日の食事' }).click()
  await expect(heading('食事')).toBeVisible()

  // Up a level each time, past none of the categories seen before.
  await right()
  await expect(page).toHaveURL(/\/life$/)
  await expect(heading('生活')).toBeVisible()
  await expect(drawer).toHaveCount(0)
  await right()
  await expect(page).toHaveURL(/:\d+\/$/)
  await expect(heading('ホーム')).toBeVisible()
  await expect(drawer).toHaveCount(0)
  await right()
  await expect(drawer).toBeVisible()
  await drawer.getByRole('link', { name: '設定' }).click()
  await expect(heading('設定')).toBeVisible()
  await page.getByRole('link', { name: /このサイトについて/ }).click()
  await expect(page).toHaveURL(/\/settings\/about$/)

  // The browser's own way back goes the same way, a reload between.
  await page.reload()
  await expect(page.getByRole('link', { name: '設定に戻る' })).toBeVisible()
  await page.goBack()
  await expect(page).toHaveURL(/\/settings$/)
  await expect(heading('設定')).toBeVisible()
  await page.goBack()
  await expect(page).toHaveURL(/:\d+\/$/)
  await expect(heading('ホーム')).toBeVisible()

  // From deep in one category to another: the home is before it.
  await bar.getByRole('link', { name: '生活' }).click()
  await page.getByRole('link', { name: '写真・自炊・ほかの日の食事' }).click()
  await page.getByRole('link', { name: 'いつもの食べ物・飲み物' }).click()
  await expect(page).toHaveURL(/\/life\/foods$/)
  await bar.getByRole('link', { name: 'カレンダー' }).click()
  await expect(heading('カレンダー')).toBeVisible()
  await page.goBack()
  await expect(page).toHaveURL(/:\d+\/$/)
  await expect(heading('ホーム')).toBeVisible()
})

test('pages pressed in quick succession keep the levels', async ({
  page,
  owner,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await owner.enter(page, '/')
  const bar = page.getByRole('navigation', { name: 'メニュー' })
  const heading = (name: string) =>
    page.getByRole('heading', { level: 1, name, exact: true })
  const press = (...links: string[]) =>
    page.evaluate((all) => {
      for (const link of all) document.querySelector<HTMLElement>(link)?.click()
    }, links)
  await expect(bar).toBeVisible()
  await press('nav a[href="/life"]', 'nav a[href="/calendar"]')
  await expect(heading('カレンダー')).toBeVisible()
  await page.goBack()
  await expect(page).toHaveURL(/:\d+\/$/)
  await expect(heading('ホーム')).toBeVisible()

  // ← pressed twice is one level.
  await bar.getByRole('link', { name: '生活' }).click()
  await page.getByRole('link', { name: '写真・自炊・ほかの日の食事' }).click()
  await expect(heading('食事')).toBeVisible()
  await page.waitForTimeout(400)
  await press('header a[href="/life"]', 'header a[href="/life"]')
  await expect(heading('生活')).toBeVisible()
  await page.waitForTimeout(500)
  await expect(page).toHaveURL(/\/life$/)
})

test('a page opened with nothing before it still goes up by levels', async ({
  page,
  owner,
}) => {
  owner.signInBrowser()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/life/weight')
  await expect(page.getByRole('link', { name: '生活に戻る' })).toBeVisible()
  await swipe(page, { x: 60, y: 30 }, { x: 320, y: 35 })
  await expect(page).toHaveURL(/\/life$/)
  await expect(
    page.getByRole('heading', { level: 1, name: '生活', exact: true }),
  ).toBeVisible()
  await swipe(page, { x: 60, y: 30 }, { x: 320, y: 35 })
  await expect(page).toHaveURL(/:\d+\/$/)
})

test('on a wider screen, going back goes to the page seen before', async ({
  page,
  owner,
}) => {
  owner.signInBrowser()
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  const menu = page.getByTestId('new-left').getByRole('navigation')
  await menu.getByRole('link', { name: 'カレンダー' }).click()
  await expect(page).toHaveURL(/\/calendar/)
  await menu.getByRole('link', { name: '生活' }).click()
  await expect(page).toHaveURL(/\/life$/)
  await page.goBack()
  await expect(page).toHaveURL(/\/calendar/)
})

test('added to a home screen, it opens as an app', async ({ page, owner }) => {
  owner.signInBrowser()
  await page.goto('/')
  const href = await page.locator('link[rel=manifest]').getAttribute('href')
  const manifest = await page.request.get(href ?? '')
  expect(manifest.headers()['content-type']).toContain('manifest+json')
  const { display, icons } = (await manifest.json()) as {
    display: string
    icons: { src: string }[]
  }
  expect(display).toBe('standalone')
  const touch = await page
    .locator('link[rel=apple-touch-icon]')
    .getAttribute('href')
  for (const src of [touch ?? '', ...icons.map((icon) => icon.src)])
    expect((await page.request.get(src)).headers()['content-type']).toBe(
      'image/png',
    )
})
