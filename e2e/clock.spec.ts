import { expect, test } from './support/fixtures'

// The clock page: the time to the second, the stopwatch and timers. They
// are kept in the tab only, so nothing is read from or sent to the server.

test('the clock shows the time to the second, and the stopwatch counts', async ({
  page,
  owner,
}) => {
  // The clock reads nothing of the account: no keys are asked for.
  owner.signInBrowser()
  await page.goto('/clock')
  const navigation = page.getByRole('navigation', {
    name: 'メインナビゲーション',
  })
  await expect(navigation.getByRole('link', { name: '時計' })).toHaveAttribute(
    'aria-current',
    'page',
  )
  await expect(page.getByTestId('clock-time')).toHaveText(/^\d\d:\d\d:\d\d$/)
  const first = await page.getByTestId('clock-time').textContent()
  await expect(page.getByTestId('clock-time')).not.toHaveText(first ?? '')

  await page.getByRole('radio', { name: 'ストップウォッチ' }).check()
  await expect(page).toHaveURL(/tab=stopwatch/)
  const time = page.getByTestId('stopwatch-time')
  await expect(time).toHaveText('00:00.00')
  // Only what does something can be pressed.
  await expect(page.getByRole('button', { name: '一時停止' })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'リセット' })).toBeDisabled()
  await page.getByRole('button', { name: '開始' }).click()
  await expect(page.getByRole('button', { name: '開始' })).toBeDisabled()
  await expect(time).not.toHaveText('00:00.00')
  await page.getByRole('button', { name: 'ラップ' }).click()
  await page.getByRole('button', { name: 'ラップ' }).click()
  await expect(page.getByText('ラップ 2')).toBeVisible()

  // It keeps counting on another page.
  await navigation.getByRole('link', { name: 'ホーム' }).click()
  await navigation.getByRole('link', { name: '時計' }).click()
  await page.getByRole('radio', { name: 'ストップウォッチ' }).check()
  await expect(page.getByText('ラップ 2')).toBeVisible()
  await page.getByRole('button', { name: '一時停止' }).click()
  const paused = await time.textContent()
  await page.waitForTimeout(300)
  await expect(time).toHaveText(paused ?? '')
  await page.getByRole('button', { name: 'リセット' }).click()
  await expect(time).toHaveText('00:00.00')
  await expect(page.getByText('ラップ 1')).toHaveCount(0)
})

test('a timer rings on any page until it is stopped or extended', async ({
  page,
  owner,
}) => {
  owner.signInBrowser()
  await page.goto('/clock?tab=timer')
  await page.getByLabel('秒').fill('2')
  await page.getByLabel('名前（任意）').fill('お茶')
  await page.getByRole('button', { name: '開始' }).click()
  const going = page.getByRole('listitem', { name: 'お茶' })
  await expect(going).toBeVisible()
  await expect(going.getByRole('button', { name: '再開' })).toBeDisabled()

  // Another timer is paused and does not ring.
  await page.getByRole('button', { name: '1分' }).click()
  const minute = page.getByRole('listitem', { name: '1分' })
  await minute.getByRole('button', { name: '一時停止' }).click()
  await expect(minute.getByRole('button', { name: '再開' })).toBeEnabled()

  await page
    .getByRole('navigation', { name: 'メインナビゲーション' })
    .getByRole('link', { name: 'ホーム' })
    .click()
  const alert = page.getByRole('dialog', { name: 'タイマー' })
  await expect(alert).toBeVisible({ timeout: 5000 })
  await expect(alert).toContainText('お茶')
  // Only its own buttons end it: no 閉じる, Esc, or a click outside.
  await expect(alert.getByRole('button', { name: '閉じる' })).toHaveCount(0)
  await page.waitForTimeout(500)
  await page.keyboard.press('Escape')
  await page.mouse.click(5, 5)
  await expect(alert).toBeVisible()
  await alert.getByRole('button', { name: '1分延ばす' }).click()
  await expect(alert).toBeHidden()

  await page
    .getByRole('navigation', { name: 'メインナビゲーション' })
    .getByRole('link', { name: '時計' })
    .click()
  await page.getByRole('radio', { name: 'タイマー' }).check()
  await expect(going).toContainText(/0[01]:[0-5]\d/)
  await going.getByRole('button', { name: '取りやめ' }).click()
  await expect(going).toHaveCount(0)
  await expect(minute).toBeVisible()
})
