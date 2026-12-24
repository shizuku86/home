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
  await page.goto('/new')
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
  await expect(page).toHaveURL(/\/new\/life$/)
  await expect(drawer).toHaveCount(0)
})

test('wider than a phone, a swipe does not slide the menu in', async ({
  page,
  owner,
}) => {
  owner.signInBrowser()
  await page.setViewportSize({ width: 800, height: 900 })
  await page.goto('/new')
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
  await page.goto('/new')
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
